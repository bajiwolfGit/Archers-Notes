import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { post_status, user_role } from '../generated/prisma/client.js';
import {
  checkPostFiles,
  type CheckedPostFile,
  type UploadedPostFile,
} from '../posts/post-files.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SupabaseStorageService } from '../storage/supabase-storage.service.js';
import {
  commentSelectFor,
  toCommentResponse,
  toCommentThreads,
  type CommentResponse,
  type CommentViewer,
} from './comment-response.js';
import { MAX_FILES_PER_COMMENT } from './comments.constants.js';
import { CreateCommentDto } from './dto/create-comment.dto.js';
import { UpdateCommentDto } from './dto/update-comment.dto.js';

// What the like and unlike endpoints answer with
export interface CommentLikeResult {
  likes: number;
  liked: boolean;
}

// A stored file, as written to comment_files
interface StoredFile {
  file_url: string;
  file_type: string;
}

// True when the HTML has visible text once its tags are taken out.
// "<p></p>" (what an empty editor sends) has none.
export function hasText(html: string | undefined | null): boolean {
  if (!html) return false;

  return (
    html
      .replace(/<[^>]*>/g, '')
      .replace(/&nbsp;|&#160;/g, ' ')
      .trim() !== ''
  );
}

@Injectable()
export class CommentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: SupabaseStorageService,
    private readonly notifications: NotificationsService,
  ) {}

  // READ: a post's comments, oldest first, each with its replies. Anyone can
  // read the comments of a published post; admins can also read those of a
  // hidden (archived) or pending post.
  async findForPost(postId: string, viewerId?: string) {
    const post = await this.prisma.posts.findUnique({
      where: { post_id: postId },
      select: { status: true },
    });

    const viewer: CommentViewer = {
      id: viewerId,
      isAdmin: viewerId ? await this.isAdmin(viewerId) : false,
    };

    const visible =
      post?.status === post_status.published ||
      (viewer.isAdmin &&
        post !== null &&
        post.status !== post_status.draft &&
        post.status !== post_status.deleted);

    if (!visible) {
      throw new NotFoundException('Post not found');
    }

    const rows = await this.prisma.comments.findMany({
      where: { post_id: postId },
      orderBy: { created_at: 'asc' },
      select: commentSelectFor(viewerId),
    });

    return toCommentThreads(rows, viewer);
  }

  // CREATE: a comment on a published post, or a reply to one of its
  // comments. Replies are one level deep: a reply to a reply is filed under
  // the top-level comment. Uploaded files go to the comment-files bucket.
  async create(
    postId: string,
    userId: string,
    dto: CreateCommentDto,
    files: UploadedPostFile[] = [],
  ) {
    await this.ensurePublishedPost(postId);

    const checkedFiles = checkPostFiles(files);
    this.ensureFileCount(checkedFiles.length);

    if (!hasText(dto.body) && checkedFiles.length === 0) {
      throw new BadRequestException('A comment needs text or a file');
    }

    const parentId = dto.parent_id
      ? await this.findReplyTarget(postId, dto.parent_id)
      : null;

    // The id is chosen here so the files can be stored under it before the
    // comment row exists
    const commentId = randomUUID();
    const stored = await this.uploadFiles(userId, commentId, checkedFiles);

    try {
      const row = await this.prisma.comments.create({
        data: {
          comment_id: commentId,
          post_id: postId,
          user_id: userId,
          parent_id: parentId,
          body: dto.body ?? '',
          ...(stored.length > 0 && { comment_files: { create: stored } }),
        },
        select: commentSelectFor(userId),
      });

      await this.notifications.commentCreated(
        postId,
        commentId,
        userId,
        dto.parent_id,
      );

      return toCommentResponse(row, { id: userId, isAdmin: false });
    } catch (error) {
      // The comment was not saved, so its files would never be used
      await this.storage.removeCommentFiles(stored.map((file) => file.file_url));
      throw error;
    }
  }

  // UPDATE: author only. Changes the text and adds or removes files.
  async update(
    commentId: string,
    userId: string,
    dto: UpdateCommentDto,
    files: UploadedPostFile[] = [],
  ) {
    const existing = await this.findLiveComment(commentId);

    if (existing.user_id !== userId) {
      throw new ForbiddenException('You can only edit your own comments');
    }

    const checkedFiles = checkPostFiles(files);

    // Only ids that belong to this comment count, so another comment's files
    // can never be touched
    const removeIds = new Set(dto.remove_file_ids ?? []);
    const removedFiles = existing.comment_files.filter((file) =>
      removeIds.has(file.file_id),
    );

    const fileCount =
      existing.comment_files.length - removedFiles.length + checkedFiles.length;
    this.ensureFileCount(fileCount);

    const body = dto.body ?? existing.body;
    if (!hasText(body) && fileCount === 0) {
      throw new BadRequestException('A comment needs text or a file');
    }

    const added = await this.uploadFiles(userId, commentId, checkedFiles);

    let response: CommentResponse;

    try {
      response = await this.prisma.$transaction(async (tx) => {
        if (removedFiles.length > 0) {
          await tx.comment_files.deleteMany({
            where: {
              comment_id: commentId,
              file_id: { in: removedFiles.map((file) => file.file_id) },
            },
          });
        }

        if (added.length > 0) {
          await tx.comment_files.createMany({
            data: added.map((file) => ({ comment_id: commentId, ...file })),
          });
        }

        const row = await tx.comments.update({
          where: { comment_id: commentId },
          data: { body: dto.body, updated_at: new Date() },
          select: commentSelectFor(userId),
        });

        return toCommentResponse(row, { id: userId, isAdmin: false });
      });
    } catch (error) {
      // Nothing was saved, so the new uploads are not needed
      await this.storage.removeCommentFiles(added.map((file) => file.file_url));
      throw error;
    }

    // Only now that the rows are gone are the removed files deleted from
    // the bucket
    await this.storage.removeCommentFiles(
      removedFiles.map((file) => file.file_url),
    );

    return response;
  }

  // DELETE (soft): the author or an admin. The row stays with deleted_at
  // set, so its replies and any reports still point to it; reads show it as
  // deleted. Its files stay in the bucket, as a deleted post's do.
  async remove(commentId: string, userId: string) {
    const existing = await this.findLiveComment(commentId);

    if (existing.user_id !== userId && !(await this.isAdmin(userId))) {
      throw new ForbiddenException('You can only delete your own comments');
    }

    await this.prisma.comments.update({
      where: { comment_id: commentId },
      data: { deleted_at: new Date() },
    });
  }

  // LIKE: the logged-in user likes a comment. Liking it again changes
  // nothing. Answers with the comment's new like count.
  async like(commentId: string, userId: string): Promise<CommentLikeResult> {
    await this.ensureLikeable(commentId);

    await this.prisma.comment_votes.upsert({
      where: { user_id_comment_id: { user_id: userId, comment_id: commentId } },
      create: { user_id: userId, comment_id: commentId, value: 1 },
      update: { value: 1 },
    });
    await this.notifications.commentLiked(commentId, userId);

    return { likes: await this.countLikes(commentId), liked: true };
  }

  // UNLIKE: removes the logged-in user's like, if there is one
  async unlike(commentId: string, userId: string): Promise<CommentLikeResult> {
    await this.ensureLikeable(commentId);

    await this.prisma.comment_votes.deleteMany({
      where: { user_id: userId, comment_id: commentId },
    });

    return { likes: await this.countLikes(commentId), liked: false };
  }

  // A comment that is not deleted, on a post that is not deleted. Anything
  // else is answered as missing.
  private async findLiveComment(commentId: string) {
    const comment = await this.prisma.comments.findUnique({
      where: { comment_id: commentId },
      select: {
        user_id: true,
        body: true,
        deleted_at: true,
        posts: { select: { status: true } },
        comment_files: { select: { file_id: true, file_url: true } },
      },
    });

    if (
      !comment ||
      comment.deleted_at !== null ||
      comment.posts.status === post_status.deleted
    ) {
      throw new NotFoundException('Comment not found');
    }

    return comment;
  }

  // Only comments that are not deleted, on published posts, can be liked
  private async ensureLikeable(commentId: string) {
    const comment = await this.prisma.comments.findUnique({
      where: { comment_id: commentId },
      select: { deleted_at: true, posts: { select: { status: true } } },
    });

    if (
      !comment ||
      comment.deleted_at !== null ||
      comment.posts.status !== post_status.published
    ) {
      throw new NotFoundException('Comment not found');
    }
  }

  // Same count as "likes" in a comment response
  private countLikes(commentId: string) {
    return this.prisma.comment_votes.count({
      where: { comment_id: commentId, value: { gt: 0 } },
    });
  }

  // New comments are only allowed on published posts
  private async ensurePublishedPost(postId: string) {
    const post = await this.prisma.posts.findUnique({
      where: { post_id: postId },
      select: { status: true },
    });

    if (post?.status !== post_status.published) {
      throw new NotFoundException('Post not found');
    }
  }

  // The comment a reply is filed under: the given comment, or its own parent
  // when it is a reply itself. It must belong to the same post and not be
  // deleted.
  private async findReplyTarget(postId: string, parentId: string) {
    const parent = await this.prisma.comments.findUnique({
      where: { comment_id: parentId },
      select: { post_id: true, parent_id: true, deleted_at: true },
    });

    if (!parent || parent.post_id !== postId) {
      throw new BadRequestException('The comment being replied to was not found');
    }
    if (parent.deleted_at !== null) {
      throw new BadRequestException('You cannot reply to a deleted comment');
    }

    return parent.parent_id ?? parentId;
  }

  private ensureFileCount(count: number) {
    if (count > MAX_FILES_PER_COMMENT) {
      throw new BadRequestException(
        `A comment can have at most ${MAX_FILES_PER_COMMENT} files`,
      );
    }
  }

  private async isAdmin(userId: string) {
    const user = await this.prisma.users.findUnique({
      where: { id: userId },
      select: { role: true },
    });

    return user?.role === user_role.admin;
  }

  // Uploads checked files to the comment-files bucket under
  // <userId>/<commentId>/<random>/<file name>. The random folder keeps two
  // files with the same name apart.
  private async uploadFiles(
    userId: string,
    commentId: string,
    files: CheckedPostFile[],
  ): Promise<StoredFile[]> {
    if (files.length === 0) return [];

    const urls = await this.storage.uploadCommentFiles(
      files.map((file) => ({
        path: `${userId}/${commentId}/${randomUUID()}/${file.fileName}`,
        data: file.data,
        contentType: file.contentType,
      })),
    );

    return urls.map((url, index) => ({
      file_url: url,
      file_type: files[index].fileType,
    }));
  }
}
