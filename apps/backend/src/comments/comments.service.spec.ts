import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { UploadedPostFile } from '../posts/post-files.js';
import type { NotificationsService } from '../notifications/notifications.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { SupabaseStorageService } from '../storage/supabase-storage.service.js';
import { CommentsService, hasText } from './comments.service.js';

const AUTHOR = '11111111-1111-4111-8111-111111111111';
const STRANGER = '22222222-2222-4222-8222-222222222222';
const POST_ID = '33333333-3333-4333-8333-333333333333';
const ADMIN = '44444444-4444-4444-8444-444444444444';
const COMMENT_ID = '55555555-5555-4555-8555-555555555555';
const PARENT_ID = '66666666-6666-4666-8666-666666666666';
const OTHER_POST = '77777777-7777-4777-8777-777777777777';
const BUCKET_URL =
  'https://demo.supabase.co/storage/v1/object/public/comment-files/';
const STORED_PDF = `${BUCKET_URL}${AUTHOR}/${COMMENT_ID}/r/notes.pdf`;

function upload(
  mimetype: string,
  bytes: number[] | string,
  originalname = 'file',
): UploadedPostFile {
  const buffer = Buffer.from(bytes as never);
  return { originalname, mimetype, size: buffer.length, buffer };
}

const pngUpload = () =>
  upload('image/png', [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0], 'a.png');
const pdfUpload = () => upload('application/pdf', '%PDF-1.7 ...', 'b.pdf');

// Stands in for Supabase Storage: each upload "succeeds" and returns a URL
// built from the path it was given
function createStorageMock() {
  return {
    uploadCommentFiles: vi.fn((files: { path: string }[]) =>
      Promise.resolve(files.map((file) => `${BUCKET_URL}${file.path}`)),
    ),
    removeCommentFiles: vi.fn().mockResolvedValue(undefined),
  };
}

// A row shaped like what Prisma returns for commentSelectFor()
function commentRow(overrides: Record<string, unknown> = {}) {
  return {
    comment_id: COMMENT_ID,
    post_id: POST_ID,
    parent_id: null,
    user_id: AUTHOR,
    body: '<p>Thanks!</p>',
    is_anonymous: false,
    created_at: new Date('2026-12-01T00:00:00Z'),
    updated_at: null,
    deleted_at: null,
    users: { id: AUTHOR, name: 'Alex', username: 'alex', avatar_url: null },
    comment_files: [],
    comment_votes: [],
    _count: { comment_votes: 3 },
    ...overrides,
  };
}

// What findLiveComment() loads before an edit or delete
function liveRow(overrides: Record<string, unknown> = {}) {
  return {
    user_id: AUTHOR,
    body: '<p>Thanks!</p>',
    deleted_at: null,
    posts: { status: 'published' },
    comment_files: [{ file_id: 'f1', file_url: STORED_PDF }],
    ...overrides,
  };
}

function createPrismaMock() {
  const prisma = {
    posts: {
      findUnique: vi.fn().mockResolvedValue({ status: 'published' }),
    },
    comments: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn(),
      create: vi.fn().mockResolvedValue(commentRow()),
      update: vi.fn().mockResolvedValue(commentRow()),
    },
    comment_files: {
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      createMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    comment_votes: {
      upsert: vi.fn().mockResolvedValue({}),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
      count: vi.fn().mockResolvedValue(4),
    },
    users: {
      findUnique: vi.fn().mockResolvedValue({ role: 'student' }),
    },
    $transaction: vi.fn(),
  };

  prisma.$transaction.mockImplementation(
    (callback: (tx: typeof prisma) => unknown) => callback(prisma),
  );

  return prisma;
}

describe('hasText', () => {
  it('ignores tags and non-breaking spaces', () => {
    expect(hasText('<p>Hi</p>')).toBe(true);
    expect(hasText('<p></p>')).toBe(false);
    expect(hasText('<p>&nbsp; </p>')).toBe(false);
    expect(hasText('')).toBe(false);
    expect(hasText(undefined)).toBe(false);
  });
});

describe('CommentsService', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let storage: ReturnType<typeof createStorageMock>;
  let service: CommentsService;

  beforeEach(() => {
    prisma = createPrismaMock();
    storage = createStorageMock();
    service = new CommentsService(
      prisma as unknown as PrismaService,
      storage as unknown as SupabaseStorageService,
      { commentCreated: vi.fn(), commentLiked: vi.fn() } as unknown as NotificationsService,
    );
  });

  describe('findForPost', () => {
    it('lists the comments oldest first, with replies under their comment', async () => {
      prisma.comments.findMany.mockResolvedValue([
        commentRow(),
        commentRow({
          comment_id: 'reply',
          parent_id: COMMENT_ID,
          user_id: STRANGER,
          users: { id: STRANGER, name: 'Sam', username: 'sam', avatar_url: null },
        }),
      ]);

      const result = await service.findForPost(POST_ID);

      const args = prisma.comments.findMany.mock.calls[0][0];
      expect(args.where).toEqual({ post_id: POST_ID });
      expect(args.orderBy).toEqual({ created_at: 'asc' });
      expect(result).toHaveLength(1);
      expect(result[0].replies.map((reply) => reply.comment_id)).toEqual([
        'reply',
      ]);
    });

    it('returns the API shape, without user_id or vote rows', async () => {
      prisma.comments.findMany.mockResolvedValue([commentRow()]);

      const [comment] = await service.findForPost(POST_ID);

      expect(comment).toEqual({
        comment_id: COMMENT_ID,
        post_id: POST_ID,
        parent_id: null,
        body: '<p>Thanks!</p>',
        is_anonymous: false,
        created_at: new Date('2026-12-01T00:00:00Z'),
        updated_at: null,
        edited: false,
        deleted: false,
        author: { id: AUTHOR, name: 'Alex', username: 'alex', avatar_url: null },
        files: [],
        likes: 3,
        liked_by_me: false,
        is_mine: false,
        replies: [],
      });
    });

    it('marks the viewer’s own comments and likes', async () => {
      prisma.comments.findMany.mockResolvedValue([
        commentRow({ comment_votes: [{ value: 1 }] }),
      ]);

      const [comment] = await service.findForPost(POST_ID, AUTHOR);

      expect(comment.is_mine).toBe(true);
      expect(comment.liked_by_me).toBe(true);
      const votes = prisma.comments.findMany.mock.calls[0][0].select.comment_votes;
      expect(votes.where).toEqual({
        user_id: { equals: AUTHOR },
        value: { gt: 0 },
      });
    });

    it('matches no likes for a logged-out viewer', async () => {
      await service.findForPost(POST_ID);

      const votes = prisma.comments.findMany.mock.calls[0][0].select.comment_votes;
      expect(votes.where.user_id).toEqual({ in: [] });
    });

    it('marks edited comments', async () => {
      prisma.comments.findMany.mockResolvedValue([
        commentRow({ updated_at: new Date('2026-12-02T00:00:00Z') }),
      ]);

      const [comment] = await service.findForPost(POST_ID);

      expect(comment.edited).toBe(true);
    });

    it('keeps a deleted comment with replies as an empty placeholder', async () => {
      prisma.comments.findMany.mockResolvedValue([
        commentRow({
          deleted_at: new Date(),
          comment_files: [{ file_id: 'f1', file_url: STORED_PDF, file_type: 'application/pdf' }],
        }),
        commentRow({ comment_id: 'reply', parent_id: COMMENT_ID }),
      ]);

      const [comment] = await service.findForPost(POST_ID, AUTHOR);

      expect(comment).toMatchObject({
        deleted: true,
        body: null,
        author: null,
        files: [],
        is_mine: false,
      });
      expect(comment.replies).toHaveLength(1);
    });

    it('leaves out deleted replies, and deleted comments with no replies', async () => {
      prisma.comments.findMany.mockResolvedValue([
        commentRow({ comment_id: 'gone', deleted_at: new Date() }),
        commentRow(),
        commentRow({
          comment_id: 'deleted-reply',
          parent_id: COMMENT_ID,
          deleted_at: new Date(),
        }),
      ]);

      const result = await service.findForPost(POST_ID);

      expect(result.map((comment) => comment.comment_id)).toEqual([COMMENT_ID]);
      expect(result[0].replies).toEqual([]);
    });

    it('files a reply to a reply under the top-level comment', async () => {
      prisma.comments.findMany.mockResolvedValue([
        commentRow(),
        commentRow({ comment_id: 'reply', parent_id: COMMENT_ID }),
        commentRow({ comment_id: 'nested', parent_id: 'reply' }),
      ]);

      const [comment] = await service.findForPost(POST_ID);

      expect(comment.replies.map((reply) => reply.comment_id)).toEqual([
        'reply',
        'nested',
      ]);
    });

    it('hides the author of an anonymous comment from other students', async () => {
      prisma.comments.findMany.mockResolvedValue([
        commentRow({ is_anonymous: true }),
      ]);

      const [comment] = await service.findForPost(POST_ID, STRANGER);

      expect(comment.author).toBeNull();
    });

    it('shows the author of an anonymous comment to the author and admins', async () => {
      prisma.comments.findMany.mockResolvedValue([
        commentRow({ is_anonymous: true }),
      ]);

      const [own] = await service.findForPost(POST_ID, AUTHOR);
      expect(own.author?.id).toBe(AUTHOR);

      prisma.users.findUnique.mockResolvedValue({ role: 'admin' });
      const [asAdmin] = await service.findForPost(POST_ID, ADMIN);
      expect(asAdmin.author?.id).toBe(AUTHOR);
    });

    it.each(['draft', 'deleted', 'archived'])(
      'answers 404 for a %s post',
      async (status) => {
        prisma.posts.findUnique.mockResolvedValue({ status });

        await expect(service.findForPost(POST_ID, STRANGER)).rejects.toThrow(
          NotFoundException,
        );
      },
    );

    it('answers 404 for a missing post', async () => {
      prisma.posts.findUnique.mockResolvedValue(null);

      await expect(service.findForPost(POST_ID)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('lets admins read the comments of a hidden post', async () => {
      prisma.posts.findUnique.mockResolvedValue({ status: 'archived' });
      prisma.users.findUnique.mockResolvedValue({ role: 'admin' });

      await expect(service.findForPost(POST_ID, ADMIN)).resolves.toEqual([]);
    });
  });

  describe('create', () => {
    it('saves a comment by the logged-in user', async () => {
      const result = await service.create(POST_ID, AUTHOR, {
        body: '<p>Thanks!</p>',
      });

      const { data } = prisma.comments.create.mock.calls[0][0];
      expect(data).toMatchObject({
        post_id: POST_ID,
        user_id: AUTHOR,
        parent_id: null,
        body: '<p>Thanks!</p>',
      });
      expect(data.comment_files).toBeUndefined();
      expect(result.is_mine).toBe(true);
    });

    it('uploads files to <user>/<comment>/<random>/<name> and saves them', async () => {
      await service.create(POST_ID, AUTHOR, { body: '' }, [
        pngUpload(),
        pdfUpload(),
      ]);

      const uploads = storage.uploadCommentFiles.mock.calls[0][0];
      const { data } = prisma.comments.create.mock.calls[0][0];
      const paths = uploads.map((file: { path: string }) => file.path.split('/'));

      expect(paths.map((parts: string[]) => parts[0])).toEqual([AUTHOR, AUTHOR]);
      expect(paths.map((parts: string[]) => parts[1])).toEqual([
        data.comment_id,
        data.comment_id,
      ]);
      expect(paths.map((parts: string[]) => parts[3])).toEqual(['a.png', 'b.pdf']);
      expect(new Set(paths.map((parts: string[]) => parts[2])).size).toBe(2);
      expect(data.comment_files.create).toEqual([
        { file_url: `${BUCKET_URL}${uploads[0].path}`, file_type: 'image/png' },
        {
          file_url: `${BUCKET_URL}${uploads[1].path}`,
          file_type: 'application/pdf',
        },
      ]);
    });

    it('needs text or a file', async () => {
      await expect(
        service.create(POST_ID, AUTHOR, { body: '<p></p>' }),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.comments.create).not.toHaveBeenCalled();
    });

    it('allows at most 5 files', async () => {
      const files = Array.from({ length: 6 }, pdfUpload);

      await expect(
        service.create(POST_ID, AUTHOR, { body: '<p>x</p>' }, files),
      ).rejects.toThrow(BadRequestException);
      expect(storage.uploadCommentFiles).not.toHaveBeenCalled();
    });

    it('rejects a file that is not an allowed type', async () => {
      await expect(
        service.create(POST_ID, AUTHOR, { body: '<p>x</p>' }, [
          upload('text/plain', 'hello', 'a.txt'),
        ]),
      ).rejects.toThrow(BadRequestException);
    });

    it.each(['draft', 'archived', 'deleted'])(
      'answers 404 on a %s post',
      async (status) => {
        prisma.posts.findUnique.mockResolvedValue({ status });

        await expect(
          service.create(POST_ID, AUTHOR, { body: '<p>x</p>' }),
        ).rejects.toThrow(NotFoundException);
      },
    );

    it('saves a reply under its parent', async () => {
      prisma.comments.findUnique.mockResolvedValue({
        post_id: POST_ID,
        parent_id: null,
        deleted_at: null,
      });

      await service.create(POST_ID, AUTHOR, {
        body: '<p>x</p>',
        parent_id: PARENT_ID,
      });

      expect(prisma.comments.create.mock.calls[0][0].data.parent_id).toBe(
        PARENT_ID,
      );
    });

    it('files a reply to a reply under the top-level comment', async () => {
      prisma.comments.findUnique.mockResolvedValue({
        post_id: POST_ID,
        parent_id: COMMENT_ID,
        deleted_at: null,
      });

      await service.create(POST_ID, AUTHOR, {
        body: '<p>x</p>',
        parent_id: PARENT_ID,
      });

      expect(prisma.comments.create.mock.calls[0][0].data.parent_id).toBe(
        COMMENT_ID,
      );
    });

    it('rejects a reply to a comment on another post', async () => {
      prisma.comments.findUnique.mockResolvedValue({
        post_id: OTHER_POST,
        parent_id: null,
        deleted_at: null,
      });

      await expect(
        service.create(POST_ID, AUTHOR, { body: '<p>x</p>', parent_id: PARENT_ID }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects a reply to a deleted comment', async () => {
      prisma.comments.findUnique.mockResolvedValue({
        post_id: POST_ID,
        parent_id: null,
        deleted_at: new Date(),
      });

      await expect(
        service.create(POST_ID, AUTHOR, { body: '<p>x</p>', parent_id: PARENT_ID }),
      ).rejects.toThrow(BadRequestException);
    });

    it('deletes the uploads again when the comment cannot be saved', async () => {
      prisma.comments.create.mockRejectedValue(new Error('db down'));

      await expect(
        service.create(POST_ID, AUTHOR, { body: '' }, [pdfUpload()]),
      ).rejects.toThrow('db down');

      const uploaded = storage.uploadCommentFiles.mock.calls[0][0];
      expect(storage.removeCommentFiles).toHaveBeenCalledWith([
        `${BUCKET_URL}${uploaded[0].path}`,
      ]);
    });
  });

  describe('update', () => {
    beforeEach(() => {
      prisma.comments.findUnique.mockResolvedValue(liveRow());
    });

    it('changes the text and sets updated_at', async () => {
      await service.update(COMMENT_ID, AUTHOR, { body: '<p>Edited</p>' });

      const args = prisma.comments.update.mock.calls[0][0];
      expect(args.where).toEqual({ comment_id: COMMENT_ID });
      expect(args.data.body).toBe('<p>Edited</p>');
      expect(args.data.updated_at).toBeInstanceOf(Date);
    });

    it('removes only files that belong to the comment, then deletes them from the bucket', async () => {
      await service.update(COMMENT_ID, AUTHOR, {
        remove_file_ids: ['f1', 'someone-elses'],
      });

      expect(prisma.comment_files.deleteMany).toHaveBeenCalledWith({
        where: { comment_id: COMMENT_ID, file_id: { in: ['f1'] } },
      });
      expect(storage.removeCommentFiles).toHaveBeenLastCalledWith([STORED_PDF]);
    });

    it('adds new files', async () => {
      await service.update(COMMENT_ID, AUTHOR, {}, [pngUpload()]);

      const [row] = prisma.comment_files.createMany.mock.calls[0][0].data;
      expect(row).toMatchObject({ comment_id: COMMENT_ID, file_type: 'image/png' });
    });

    it('allows at most 5 files in total', async () => {
      const files = Array.from({ length: 5 }, pdfUpload);

      await expect(
        service.update(COMMENT_ID, AUTHOR, {}, files),
      ).rejects.toThrow(BadRequestException);
    });

    it('cannot leave the comment with no text and no files', async () => {
      await expect(
        service.update(COMMENT_ID, AUTHOR, {
          body: '<p></p>',
          remove_file_ids: ['f1'],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('answers 403 for someone else’s comment, even an admin', async () => {
      prisma.users.findUnique.mockResolvedValue({ role: 'admin' });

      await expect(
        service.update(COMMENT_ID, ADMIN, { body: '<p>x</p>' }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('answers 404 for a deleted comment', async () => {
      prisma.comments.findUnique.mockResolvedValue(
        liveRow({ deleted_at: new Date() }),
      );

      await expect(
        service.update(COMMENT_ID, AUTHOR, { body: '<p>x</p>' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('deletes new uploads again when saving fails', async () => {
      prisma.comments.update.mockRejectedValue(new Error('db down'));

      await expect(
        service.update(COMMENT_ID, AUTHOR, {}, [pngUpload()]),
      ).rejects.toThrow('db down');

      const uploaded = storage.uploadCommentFiles.mock.calls[0][0];
      expect(storage.removeCommentFiles).toHaveBeenCalledWith([
        `${BUCKET_URL}${uploaded[0].path}`,
      ]);
    });
  });

  describe('remove', () => {
    beforeEach(() => {
      prisma.comments.findUnique.mockResolvedValue(liveRow());
    });

    it('soft-deletes the author’s own comment', async () => {
      await service.remove(COMMENT_ID, AUTHOR);

      const args = prisma.comments.update.mock.calls[0][0];
      expect(args.where).toEqual({ comment_id: COMMENT_ID });
      expect(args.data.deleted_at).toBeInstanceOf(Date);
      expect(storage.removeCommentFiles).not.toHaveBeenCalled();
    });

    it('lets an admin delete anyone’s comment', async () => {
      prisma.users.findUnique.mockResolvedValue({ role: 'admin' });

      await service.remove(COMMENT_ID, ADMIN);

      expect(prisma.comments.update).toHaveBeenCalled();
    });

    it('answers 403 when another student tries', async () => {
      await expect(service.remove(COMMENT_ID, STRANGER)).rejects.toThrow(
        ForbiddenException,
      );
      expect(prisma.comments.update).not.toHaveBeenCalled();
    });

    it('answers 404 for a comment that is already deleted', async () => {
      prisma.comments.findUnique.mockResolvedValue(
        liveRow({ deleted_at: new Date() }),
      );

      await expect(service.remove(COMMENT_ID, AUTHOR)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('answers 404 for a missing comment', async () => {
      prisma.comments.findUnique.mockResolvedValue(null);

      await expect(service.remove(COMMENT_ID, AUTHOR)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('like / unlike', () => {
    beforeEach(() => {
      prisma.comments.findUnique.mockResolvedValue({
        deleted_at: null,
        posts: { status: 'published' },
      });
    });

    it('saves one like per user and answers with the new count', async () => {
      const result = await service.like(COMMENT_ID, STRANGER);

      expect(prisma.comment_votes.upsert).toHaveBeenCalledWith({
        where: {
          user_id_comment_id: { user_id: STRANGER, comment_id: COMMENT_ID },
        },
        create: { user_id: STRANGER, comment_id: COMMENT_ID, value: 1 },
        update: { value: 1 },
      });
      expect(prisma.comment_votes.count).toHaveBeenCalledWith({
        where: { comment_id: COMMENT_ID, value: { gt: 0 } },
      });
      expect(result).toEqual({ likes: 4, liked: true });
    });

    it('removes the like on unlike', async () => {
      const result = await service.unlike(COMMENT_ID, STRANGER);

      expect(prisma.comment_votes.deleteMany).toHaveBeenCalledWith({
        where: { user_id: STRANGER, comment_id: COMMENT_ID },
      });
      expect(result).toEqual({ likes: 4, liked: false });
    });

    it('answers 404 for a deleted comment', async () => {
      prisma.comments.findUnique.mockResolvedValue({
        deleted_at: new Date(),
        posts: { status: 'published' },
      });

      await expect(service.like(COMMENT_ID, STRANGER)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('answers 404 for a comment on a post that is not published', async () => {
      prisma.comments.findUnique.mockResolvedValue({
        deleted_at: null,
        posts: { status: 'archived' },
      });

      await expect(service.unlike(COMMENT_ID, STRANGER)).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
