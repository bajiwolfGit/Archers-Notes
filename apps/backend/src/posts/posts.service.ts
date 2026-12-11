import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { post_status, user_role } from '../generated/prisma/client.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SupabaseStorageService } from '../storage/supabase-storage.service.js';
import { CreatePostDto, USER_STATUSES } from './dto/create-post.dto.js';
import {
  ListMyPostsQueryDto,
  ListPostsQueryDto,
} from './dto/list-posts-query.dto.js';
import { UpdatePostDto } from './dto/update-post.dto.js';
import {
  checkPostFiles,
  type CheckedPostFile,
  type UploadedPostFile,
} from './post-files.js';
import {
  postSelectFor,
  toPostResponse,
  type PostResponse,
} from './post-response.js';
import { MAX_FILES_PER_POST } from './posts.constants.js';

// Most posts returned by one list request
const LIST_LIMIT = 50;

// A stored file, as written to post_files
interface StoredFile {
  file_url: string;
  file_type: string;
}

// What the like and unlike endpoints answer with
export interface LikeResult {
  likes: number;
  liked: boolean;
}

function isUserStatus(status: post_status): boolean {
  return (USER_STATUSES as readonly string[]).includes(status);
}

@Injectable()
export class PostsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: SupabaseStorageService,
    private readonly notifications: NotificationsService,
  ) {}

  // READ (feed): published posts only, newest first. viewerId (the logged-in
  // user, if any) is used for liked_by_me.
  async findAll(query: ListPostsQueryDto = {}, viewerId?: string) {
    const rows = await this.prisma.posts.findMany({
      where: {
        status: post_status.published,
        ...(query.course && {
          courses: { code: { equals: query.course, mode: 'insensitive' } },
        }),
      },
      orderBy: { created_at: 'desc' },
      take: LIST_LIMIT,
      select: postSelectFor(viewerId),
    });

    return rows.map(toPostResponse);
  }

  // READ (own posts): the logged-in user's posts, drafts included.
  // GET /posts/mine?status=draft is the drafts page.
  async findMine(userId: string, query: ListMyPostsQueryDto = {}) {
    const rows = await this.prisma.posts.findMany({
      where: {
        user_id: userId,
        status: query.status ?? { not: post_status.deleted },
      },
      orderBy: { updated_at: 'desc' },
      select: postSelectFor(userId),
    });

    return rows.map(toPostResponse);
  }

  // READ (user posts): published posts belonging to a specific user.
  // viewerId (the logged-in user, if any) is used for liked_by_me.
  async findUserPosts(userId: string, viewerId?: string) {
    const rows = await this.prisma.posts.findMany({
      where: {
        user_id: userId,
        status: post_status.published,
      },
      orderBy: { created_at: 'desc' },
      take: LIST_LIMIT,
      select: postSelectFor(viewerId),
    });

    return rows.map(toPostResponse);
  }

  // READ (one): anyone can open a published post. Anything else (a draft,
  // for example) is only visible to the user who created it.
  async findOne(postId: string, userId?: string) {
    const row = await this.prisma.posts.findUnique({
      where: { post_id: postId },
      select: postSelectFor(userId),
    });

    if (!row || row.status === post_status.deleted) {
      throw new NotFoundException('Post not found');
    }
    if (row.status !== post_status.published && row.users.id !== userId) {
      // Same answer as a missing post, so drafts cannot be discovered by id
      throw new NotFoundException('Post not found');
    }

    return toPostResponse(row);
  }

  // CREATE: the logged-in user becomes the post's author. Uploaded files go
  // to the post-files bucket and post_files stores their URLs.
  async create(
    userId: string,
    dto: CreatePostDto,
    files: UploadedPostFile[] = [],
  ) {
    const status = dto.status ?? post_status.draft;
    const header = dto.header ?? '';

    const checkedFiles = checkPostFiles(files);
    this.ensurePublishable(status, header);
    await this.ensureVerifiedCourse(dto.course_id);

    // The id is chosen here so the files can be stored under it before the
    // post row exists
    const postId = randomUUID();
    const stored = await this.uploadFiles(userId, postId, checkedFiles);

    try {
      const row = await this.prisma.posts.create({
        data: {
          post_id: postId,
          user_id: userId,
          course_id: dto.course_id,
          header,
          body: dto.body,
          status,
          ...(stored.length > 0 && {
            post_files: { create: stored },
          }),
        },
        select: postSelectFor(userId),
      });

      return toPostResponse(row);
    } catch (error) {
      // The post was not saved, so its files would never be used
      await this.storage.removePostFiles(stored.map((file) => file.file_url));
      throw error;
    }
  }

  // UPDATE: author only. Fields left out of the request stay as they are.
  async update(
    postId: string,
    userId: string,
    dto: UpdatePostDto,
    files: UploadedPostFile[] = [],
  ) {
    const existing = await this.findOwnedPost(postId, userId);

    // An admin editing someone else's note changes its content only; the
    // note's status is changed through /admin/notes/:id/status.
    const status = existing.asAdmin ? undefined : dto.status;

    const statusChanges = status !== undefined && status !== existing.status;

    if (statusChanges && !isUserStatus(existing.status)) {
      throw new BadRequestException(
        `A post that is ${existing.status} cannot change status`,
      );
    }

    this.ensurePublishable(
      status ?? existing.status,
      dto.header ?? existing.header,
    );

    if (dto.course_id !== undefined && dto.course_id !== existing.course_id) {
      await this.ensureVerifiedCourse(dto.course_id);
    }

    const checkedFiles = checkPostFiles(files);

    // Only ids that belong to this post count, so another post's files can
    // never be touched
    const removeIds = new Set(dto.remove_file_ids ?? []);
    const removedFiles = existing.post_files.filter((file) =>
      removeIds.has(file.file_id),
    );

    const fileCount =
      existing.post_files.length - removedFiles.length + checkedFiles.length;

    if (fileCount > MAX_FILES_PER_POST) {
      throw new BadRequestException(
        `A post can have at most ${MAX_FILES_PER_POST} files`,
      );
    }

    const now = new Date();
    const isBeingPublished =
      statusChanges && status === post_status.published;

    const added = await this.uploadFiles(userId, postId, checkedFiles);

    let response: PostResponse;

    try {
      response = await this.prisma.$transaction(async (tx) => {
        if (removedFiles.length > 0) {
          await tx.post_files.deleteMany({
            where: {
              post_id: postId,
              file_id: { in: removedFiles.map((file) => file.file_id) },
            },
          });
        }

        if (added.length > 0) {
          await tx.post_files.createMany({
            data: added.map((file) => ({ post_id: postId, ...file })),
          });
        }

        const row = await tx.posts.update({
          where: { post_id: postId },
          data: {
            header: dto.header,
            body: dto.body,
            course_id: dto.course_id,
            status,
            // updated_at has no @updatedAt in the schema, so it is set by hand
            updated_at: now,
            // A draft enters the feed at the moment it is published, not at
            // the moment the draft was first saved
            ...(isBeingPublished && { created_at: now }),
          },
          select: postSelectFor(userId),
        });

        return toPostResponse(row);
      });
    } catch (error) {
      // Nothing was saved, so the new uploads are not needed
      await this.storage.removePostFiles(added.map((file) => file.file_url));
      throw error;
    }

    // Only now that the rows are gone are the removed files deleted from
    // the bucket
    await this.storage.removePostFiles(
      removedFiles.map((file) => file.file_url),
    );

    return response;
  }

  // DELETE (soft): author only. The row stays, its status becomes "deleted"
  // and it stops appearing in every read above. Its files stay in the bucket
  // as well, since the post_files rows still point to them.
  async remove(postId: string, userId: string) {
    await this.findOwnedPost(postId, userId);

    await this.prisma.posts.update({
      where: { post_id: postId },
      data: { status: post_status.deleted, updated_at: new Date() },
    });
  }

  // LIKE: the logged-in user likes a published post. Liking it again changes
  // nothing. Answers with the post's new like count.
  async like(postId: string, userId: string): Promise<LikeResult> {
    await this.ensureLikeable(postId);

    await this.prisma.post_votes.upsert({
      where: { user_id_post_id: { user_id: userId, post_id: postId } },
      create: { user_id: userId, post_id: postId, value: 1 },
      update: { value: 1 },
    });
    await this.notifications.postLiked(postId, userId);

    return { likes: await this.countLikes(postId), liked: true };
  }

  // UNLIKE: removes the logged-in user's like, if there is one. Answers with
  // the post's new like count.
  async unlike(postId: string, userId: string): Promise<LikeResult> {
    await this.ensureLikeable(postId);

    await this.prisma.post_votes.deleteMany({
      where: { user_id: userId, post_id: postId },
    });

    return { likes: await this.countLikes(postId), liked: false };
  }

  // Only published posts can be liked or unliked. Anything else is answered
  // like a missing post, as on GET /posts/:id.
  private async ensureLikeable(postId: string) {
    const post = await this.prisma.posts.findUnique({
      where: { post_id: postId },
      select: { status: true },
    });

    if (!post || post.status !== post_status.published) {
      throw new NotFoundException('Post not found');
    }
  }

  // Same count as "likes" in a post response
  private countLikes(postId: string) {
    return this.prisma.post_votes.count({
      where: { post_id: postId, value: { gt: 0 } },
    });
  }

  // Loads a post for editing or deleting and checks that the caller owns it.
  // Admins may change anyone's note except drafts (asAdmin is then true).
  // 404 when the post is missing, deleted, or someone else's unpublished post;
  // 403 when it is someone else's published post.
  private async findOwnedPost(postId: string, userId: string) {
    const post = await this.prisma.posts.findUnique({
      where: { post_id: postId },
      select: {
        user_id: true,
        status: true,
        header: true,
        course_id: true,
        post_files: { select: { file_id: true, file_url: true } },
      },
    });

    if (!post || post.status === post_status.deleted) {
      throw new NotFoundException('Post not found');
    }

    if (post.user_id === userId) {
      return { ...post, asAdmin: false };
    }

    if (post.status !== post_status.draft && (await this.isAdmin(userId))) {
      return { ...post, asAdmin: true };
    }

    if (post.status === post_status.published) {
      throw new ForbiddenException('You can only change your own posts');
    }
    throw new NotFoundException('Post not found');
  }

  private async isAdmin(userId: string) {
    const user = await this.prisma.users.findUnique({
      where: { id: userId },
      select: { role: true },
    });

    return user?.role === user_role.admin;
  }

  // Uploads checked files to the post-files bucket under
  // <userId>/<postId>/<random>/<file name>. If any upload fails, the ones that
  // succeeded are deleted again and the error is passed on.
  private async uploadFiles(
    userId: string,
    postId: string,
    files: CheckedPostFile[],
  ): Promise<StoredFile[]> {
    const results = await Promise.allSettled(
      files.map((file) =>
        this.storage.uploadPostFile(
          // The random folder keeps two files with the same name apart
          `${userId}/${postId}/${randomUUID()}/${file.fileName}`,
          file.data,
          file.contentType,
        ),
      ),
    );

    const failure = results.find((result) => result.status === 'rejected');

    if (failure) {
      await this.storage.removePostFiles(
        results.flatMap((result) =>
          result.status === 'fulfilled' ? [result.value] : [],
        ),
      );
      throw failure.reason;
    }

    return results.map((result, index) => ({
      file_url: (result as PromiseFulfilledResult<string>).value,
      file_type: files[index].fileType,
    }));
  }

  // A draft may be untitled; a published post may not
  private ensurePublishable(status: post_status, header: string) {
    if (status === post_status.published && header === '') {
      throw new BadRequestException('header is required to publish a post');
    }
  }

  // Posts can only be filed under courses that exist and are verified
  private async ensureVerifiedCourse(courseId: number) {
    const course = await this.prisma.courses.findUnique({
      where: { course_id: courseId },
      select: { is_verified: true },
    });

    if (!course) {
      throw new BadRequestException(`Course ${courseId} does not exist`);
    }
    if (!course.is_verified) {
      throw new BadRequestException(`Course ${courseId} is not verified`);
    }
  }
}
