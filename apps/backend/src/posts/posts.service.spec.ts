import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { NotificationsService } from '../notifications/notifications.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { SupabaseStorageService } from '../storage/supabase-storage.service.js';
import type { UploadedPostFile } from './post-files.js';
import { PostsService } from './posts.service.js';

const AUTHOR = '11111111-1111-4111-8111-111111111111';
const STRANGER = '22222222-2222-4222-8222-222222222222';
const POST_ID = '33333333-3333-4333-8333-333333333333';
const ADMIN = '44444444-4444-4444-8444-444444444444';
const BUCKET_URL = 'https://demo.supabase.co/storage/v1/object/public/post-files/';
const PNG = `${BUCKET_URL}${AUTHOR}/${POST_ID}/existing.png`;

// Files as multer hands them over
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
const pptxUpload = () =>
  upload(
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    [0x50, 0x4b, 0x03, 0x04, 0],
    'c.pptx',
  );

// Stands in for Supabase Storage: each upload "succeeds" and returns a URL
// built from the path it was given
function createStorageMock() {
  return {
    uploadPostFile: vi.fn((path: string) =>
      Promise.resolve(`${BUCKET_URL}${path}`),
    ),
    removePostFiles: vi.fn().mockResolvedValue(undefined),
  };
}

// A row shaped like what Prisma returns for the service's select
function postRow(overrides: Record<string, unknown> = {}) {
  return {
    post_id: POST_ID,
    header: 'Midterms Reviewer',
    body: '<p>Notes</p>',
    status: 'published',
    created_at: new Date('2026-11-01T00:00:00Z'),
    updated_at: new Date('2026-11-01T00:00:00Z'),
    courses: { course_id: 1, code: 'STSWENG', name: 'Software Engineering' },
    users: { id: AUTHOR, name: 'Alex', username: 'alex', avatar_url: null },
    post_files: [{ file_id: 'f1', file_url: PNG, file_type: 'image/png' }],
    // The caller's own like; empty when they have not liked the post
    post_votes: [],
    _count: { comments: 2, post_votes: 5 },
    ...overrides,
  };
}

// What findOwnedPost() loads before an update or delete
function ownedRow(overrides: Record<string, unknown> = {}) {
  return {
    user_id: AUTHOR,
    status: 'published',
    header: 'Midterms Reviewer',
    course_id: 1,
    post_files: [{ file_id: 'f1', file_url: PNG }],
    ...overrides,
  };
}

function createPrismaMock() {
  const prisma = {
    posts: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn(),
      create: vi.fn().mockResolvedValue(postRow()),
      update: vi.fn().mockResolvedValue(postRow()),
    },
    post_files: {
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      createMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    post_votes: {
      upsert: vi.fn().mockResolvedValue({}),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
      count: vi.fn().mockResolvedValue(7),
    },
    courses: {
      findUnique: vi.fn().mockResolvedValue({ is_verified: true }),
    },
    // Role lookup for someone else's post (admins may change any note)
    users: {
      findUnique: vi.fn().mockResolvedValue({ role: 'student' }),
    },
    $transaction: vi.fn(),
  };

  // Run the transaction callback against the same mock
  prisma.$transaction.mockImplementation(
    (callback: (tx: typeof prisma) => unknown) => callback(prisma),
  );

  return prisma;
}

describe('PostsService', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let storage: ReturnType<typeof createStorageMock>;
  let service: PostsService;

  beforeEach(() => {
    prisma = createPrismaMock();
    storage = createStorageMock();
    service = new PostsService(
      prisma as unknown as PrismaService,
      storage as unknown as SupabaseStorageService,
      { postLiked: vi.fn() } as unknown as NotificationsService,
    );
  });

  describe('findAll', () => {
    it('only lists published posts, newest first', async () => {
      prisma.posts.findMany.mockResolvedValue([postRow()]);

      const result = await service.findAll();

      const args = prisma.posts.findMany.mock.calls[0][0];
      expect(args.where).toEqual({ status: 'published' });
      expect(args.orderBy).toEqual({ created_at: 'desc' });
      expect(result).toHaveLength(1);
    });

    it('renames relations and exposes like and comment counts', async () => {
      prisma.posts.findMany.mockResolvedValue([postRow()]);

      const [post] = await service.findAll();

      expect(post).toMatchObject({
        post_id: POST_ID,
        header: 'Midterms Reviewer',
        course: { code: 'STSWENG' },
        author: { id: AUTHOR, username: 'alex' },
        files: [{ file_id: 'f1', file_type: 'image/png' }],
        likes: 5,
        liked_by_me: false,
        comments: 2,
      });
      expect(post).not.toHaveProperty('users');
      expect(post).not.toHaveProperty('_count');
      expect(post).not.toHaveProperty('post_votes');
    });

    it("marks posts the logged-in user has liked", async () => {
      prisma.posts.findMany.mockResolvedValue([
        postRow({ post_votes: [{ value: 1 }] }),
      ]);

      const [post] = await service.findAll({}, STRANGER);

      expect(post.liked_by_me).toBe(true);
      // Only that user's own like is looked up
      expect(
        prisma.posts.findMany.mock.calls[0][0].select.post_votes.where,
      ).toEqual({ user_id: { equals: STRANGER }, value: { gt: 0 } });
    });

    it('looks up no likes when nobody is logged in', async () => {
      await service.findAll();

      // A missing user id must not turn into "every user's likes"
      expect(
        prisma.posts.findMany.mock.calls[0][0].select.post_votes.where.user_id,
      ).toEqual({ in: [] });
    });

    it('filters by course code without regard to letter case', async () => {
      await service.findAll({ course: 'stsweng' });

      expect(prisma.posts.findMany.mock.calls[0][0].where).toEqual({
        status: 'published',
        courses: { code: { equals: 'stsweng', mode: 'insensitive' } },
      });
    });
  });

  describe('findMine', () => {
    it("lists the user's own posts except deleted ones", async () => {
      await service.findMine(AUTHOR);

      expect(prisma.posts.findMany.mock.calls[0][0].where).toEqual({
        user_id: AUTHOR,
        status: { not: 'deleted' },
      });
    });

    it('lists only drafts when asked for drafts', async () => {
      await service.findMine(AUTHOR, { status: 'draft' });

      expect(prisma.posts.findMany.mock.calls[0][0].where).toEqual({
        user_id: AUTHOR,
        status: 'draft',
      });
    });
  });

  describe('findOne', () => {
    it('returns a published post to anyone, logged in or not', async () => {
      prisma.posts.findUnique.mockResolvedValue(postRow());

      await expect(service.findOne(POST_ID)).resolves.toMatchObject({
        post_id: POST_ID,
      });
      await expect(service.findOne(POST_ID, STRANGER)).resolves.toMatchObject({
        post_id: POST_ID,
      });
    });

    it('returns a draft to its author', async () => {
      prisma.posts.findUnique.mockResolvedValue(postRow({ status: 'draft' }));

      await expect(service.findOne(POST_ID, AUTHOR)).resolves.toMatchObject({
        status: 'draft',
      });
    });

    it('hides a draft from other users and from anonymous visitors', async () => {
      prisma.posts.findUnique.mockResolvedValue(postRow({ status: 'draft' }));

      await expect(service.findOne(POST_ID, STRANGER)).rejects.toThrow(
        NotFoundException,
      );
      await expect(service.findOne(POST_ID)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('treats deleted and missing posts as not found, even for the author', async () => {
      prisma.posts.findUnique.mockResolvedValue(postRow({ status: 'deleted' }));
      await expect(service.findOne(POST_ID, AUTHOR)).rejects.toThrow(
        NotFoundException,
      );

      prisma.posts.findUnique.mockResolvedValue(null);
      await expect(service.findOne(POST_ID, AUTHOR)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('create', () => {
    it('saves a draft by default, owned by the logged-in user', async () => {
      await service.create(AUTHOR, { course_id: 1, header: 'WIP' });

      expect(prisma.posts.create.mock.calls[0][0].data).toMatchObject({
        user_id: AUTHOR,
        course_id: 1,
        header: 'WIP',
        status: 'draft',
      });
    });

    it('allows an untitled draft', async () => {
      await service.create(AUTHOR, { course_id: 1, status: 'draft' });

      expect(prisma.posts.create.mock.calls[0][0].data.header).toBe('');
    });

    it('publishes when status is published', async () => {
      await service.create(AUTHOR, {
        course_id: 1,
        header: 'Reviewer',
        status: 'published',
      });

      expect(prisma.posts.create.mock.calls[0][0].data.status).toBe(
        'published',
      );
    });

    it('refuses to publish without a title', async () => {
      await expect(
        service.create(AUTHOR, { course_id: 1, status: 'published' }),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.posts.create).not.toHaveBeenCalled();
    });

    it('rejects a course that is not verified', async () => {
      prisma.courses.findUnique.mockResolvedValue({ is_verified: false });

      await expect(
        service.create(AUTHOR, { course_id: 9, header: 'x' }),
      ).rejects.toThrow('Course 9 is not verified');
      expect(prisma.posts.create).not.toHaveBeenCalled();
    });

    it('rejects a course that does not exist', async () => {
      prisma.courses.findUnique.mockResolvedValue(null);

      await expect(
        service.create(AUTHOR, { course_id: 9, header: 'x' }),
      ).rejects.toThrow('Course 9 does not exist');
    });

    it('uploads files to the bucket and stores their URLs in post_files', async () => {
      await service.create(
        AUTHOR,
        { course_id: 1, header: 'With files' },
        [pngUpload(), pdfUpload(), pptxUpload()],
      );

      const { data } = prisma.posts.create.mock.calls[0][0];
      const paths = storage.uploadPostFile.mock.calls.map(([path]) => path);

      // Stored as <author>/<the new post's id>/<random folder>/<file name>
      for (const path of paths) {
        expect(path.startsWith(`${AUTHOR}/${data.post_id}/`)).toBe(true);
      }
      expect(paths.map((path) => path.split('/').pop())).toEqual([
        'a.png',
        'b.pdf',
        'c.pptx',
      ]);
      expect(new Set(paths.map((path) => path.split('/')[2])).size).toBe(3);
      expect(paths.map((path) => path.split('.').pop())).toEqual([
        'png',
        'pdf',
        'pptx',
      ]);
      expect(data.post_files.create).toEqual([
        { file_url: `${BUCKET_URL}${paths[0]}`, file_type: 'image/png' },
        { file_url: `${BUCKET_URL}${paths[1]}`, file_type: 'application/pdf' },
        { file_url: `${BUCKET_URL}${paths[2]}`, file_type: 'pptx' },
      ]);
    });

    it('rejects a file of the wrong type before uploading anything', async () => {
      await expect(
        service.create(AUTHOR, { course_id: 1, header: 'x' }, [
          pngUpload(),
          upload('text/html', '<script>', 'evil.html'),
        ]),
      ).rejects.toThrow('evil.html is not an allowed file type');

      expect(storage.uploadPostFile).not.toHaveBeenCalled();
      expect(prisma.posts.create).not.toHaveBeenCalled();
    });

    it('does not upload anything when the course is not verified', async () => {
      prisma.courses.findUnique.mockResolvedValue({ is_verified: false });

      await expect(
        service.create(AUTHOR, { course_id: 9, header: 'x' }, [pngUpload()]),
      ).rejects.toThrow(BadRequestException);
      expect(storage.uploadPostFile).not.toHaveBeenCalled();
    });

    it('deletes the uploaded files again when the post cannot be saved', async () => {
      prisma.posts.create.mockRejectedValue(new Error('database down'));

      await expect(
        service.create(AUTHOR, { course_id: 1, header: 'x' }, [
          pngUpload(),
          pdfUpload(),
        ]),
      ).rejects.toThrow('database down');

      const uploadedUrls = await Promise.all(
        storage.uploadPostFile.mock.results.map((result) => result.value),
      );
      expect(storage.removePostFiles).toHaveBeenCalledWith(uploadedUrls);
    });

    it('deletes the other uploads when one upload fails', async () => {
      storage.uploadPostFile
        .mockResolvedValueOnce(`${BUCKET_URL}ok.png`)
        .mockRejectedValueOnce(new Error('File upload failed.'));

      await expect(
        service.create(AUTHOR, { course_id: 1, header: 'x' }, [
          pngUpload(),
          pdfUpload(),
        ]),
      ).rejects.toThrow('File upload failed.');

      expect(storage.removePostFiles).toHaveBeenCalledWith([
        `${BUCKET_URL}ok.png`,
      ]);
      expect(prisma.posts.create).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('lets the author edit a post and stamps updated_at', async () => {
      prisma.posts.findUnique.mockResolvedValue(ownedRow());

      await service.update(POST_ID, AUTHOR, { header: 'New title' });

      const args = prisma.posts.update.mock.calls[0][0];
      expect(args.where).toEqual({ post_id: POST_ID });
      expect(args.data.header).toBe('New title');
      expect(args.data.updated_at).toBeInstanceOf(Date);
      expect(args.data).not.toHaveProperty('created_at');
    });

    it("refuses to edit someone else's published post", async () => {
      prisma.posts.findUnique.mockResolvedValue(ownedRow());

      await expect(
        service.update(POST_ID, STRANGER, { header: 'Hijacked' }),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.posts.update).not.toHaveBeenCalled();
    });

    it("does not reveal someone else's draft", async () => {
      prisma.posts.findUnique.mockResolvedValue(ownedRow({ status: 'draft' }));

      await expect(
        service.update(POST_ID, STRANGER, { header: 'Hijacked' }),
      ).rejects.toThrow(NotFoundException);
      expect(prisma.posts.update).not.toHaveBeenCalled();
    });

    it("lets an admin edit someone else's post but not its status", async () => {
      prisma.posts.findUnique.mockResolvedValue(ownedRow());
      prisma.users.findUnique.mockResolvedValue({ role: 'admin' });

      await service.update(POST_ID, ADMIN, {
        header: 'Fixed title',
        status: 'draft',
      });

      const { data } = prisma.posts.update.mock.calls[0][0];
      expect(data.header).toBe('Fixed title');
      expect(data.status).toBeUndefined();
    });

    it("does not let an admin edit someone else's draft", async () => {
      prisma.posts.findUnique.mockResolvedValue(ownedRow({ status: 'draft' }));
      prisma.users.findUnique.mockResolvedValue({ role: 'admin' });

      await expect(
        service.update(POST_ID, ADMIN, { header: 'Peek' }),
      ).rejects.toThrow(NotFoundException);
      expect(prisma.posts.update).not.toHaveBeenCalled();
    });

    it('publishes a draft and dates it from the moment of publishing', async () => {
      prisma.posts.findUnique.mockResolvedValue(ownedRow({ status: 'draft' }));

      await service.update(POST_ID, AUTHOR, { status: 'published' });

      const { data } = prisma.posts.update.mock.calls[0][0];
      expect(data.status).toBe('published');
      expect(data.created_at).toBeInstanceOf(Date);
    });

    it('refuses to publish a draft that has no title', async () => {
      prisma.posts.findUnique.mockResolvedValue(
        ownedRow({ status: 'draft', header: '' }),
      );

      await expect(
        service.update(POST_ID, AUTHOR, { status: 'published' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('refuses to clear the title of a published post', async () => {
      prisma.posts.findUnique.mockResolvedValue(ownedRow());

      await expect(
        service.update(POST_ID, AUTHOR, { header: '' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('does not let the author change the status of an archived post', async () => {
      prisma.posts.findUnique.mockResolvedValue(
        ownedRow({ status: 'archived' }),
      );

      await expect(
        service.update(POST_ID, AUTHOR, { status: 'published' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('checks the course only when it changes', async () => {
      prisma.posts.findUnique.mockResolvedValue(ownedRow());

      await service.update(POST_ID, AUTHOR, { course_id: 1 });
      expect(prisma.courses.findUnique).not.toHaveBeenCalled();

      prisma.courses.findUnique.mockResolvedValue({ is_verified: false });
      await expect(
        service.update(POST_ID, AUTHOR, { course_id: 2 }),
      ).rejects.toThrow('Course 2 is not verified');
    });

    it('removes a file from the database and then from the bucket', async () => {
      prisma.posts.findUnique.mockResolvedValue(ownedRow());

      await service.update(POST_ID, AUTHOR, { remove_file_ids: ['f1'] });

      expect(prisma.post_files.deleteMany).toHaveBeenCalledWith({
        where: { post_id: POST_ID, file_id: { in: ['f1'] } },
      });
      expect(storage.removePostFiles).toHaveBeenCalledWith([PNG]);
    });

    it("ignores file ids that belong to another post", async () => {
      prisma.posts.findUnique.mockResolvedValue(ownedRow());

      await service.update(POST_ID, AUTHOR, {
        remove_file_ids: ['someone-elses-file'],
      });

      expect(prisma.post_files.deleteMany).not.toHaveBeenCalled();
      expect(storage.removePostFiles).toHaveBeenCalledWith([]);
    });

    it('uploads new files and keeps the existing ones', async () => {
      prisma.posts.findUnique.mockResolvedValue(ownedRow());

      await service.update(POST_ID, AUTHOR, {}, [pngUpload()]);

      const [path] = storage.uploadPostFile.mock.calls[0];
      expect(path.startsWith(`${AUTHOR}/${POST_ID}/`)).toBe(true);
      expect(prisma.post_files.deleteMany).not.toHaveBeenCalled();
      expect(prisma.post_files.createMany).toHaveBeenCalledWith({
        data: [
          {
            post_id: POST_ID,
            file_url: `${BUCKET_URL}${path}`,
            file_type: 'image/png',
          },
        ],
      });
    });

    it('refuses to go over the file limit, counting the files already there', async () => {
      prisma.posts.findUnique.mockResolvedValue(
        ownedRow({
          post_files: Array.from({ length: 10 }, (_, index) => ({
            file_id: `f${index}`,
            file_url: `${BUCKET_URL}${index}.png`,
          })),
        }),
      );

      await expect(
        service.update(POST_ID, AUTHOR, {}, [pngUpload()]),
      ).rejects.toThrow('A post can have at most 10 files');
      expect(storage.uploadPostFile).not.toHaveBeenCalled();
      expect(prisma.posts.update).not.toHaveBeenCalled();

      // Removing one makes room for one
      await service.update(POST_ID, AUTHOR, { remove_file_ids: ['f0'] }, [
        pngUpload(),
      ]);
      expect(storage.uploadPostFile).toHaveBeenCalledTimes(1);
    });

    it('keeps everything as it was when saving fails', async () => {
      prisma.posts.findUnique.mockResolvedValue(ownedRow());
      prisma.$transaction.mockRejectedValue(new Error('database down'));

      await expect(
        service.update(POST_ID, AUTHOR, { remove_file_ids: ['f1'] }, [
          pngUpload(),
        ]),
      ).rejects.toThrow('database down');

      const newUrl = await storage.uploadPostFile.mock.results[0].value;
      // The new upload is cleaned up; the file that was to be removed stays
      expect(storage.removePostFiles).toHaveBeenCalledTimes(1);
      expect(storage.removePostFiles).toHaveBeenCalledWith([newUrl]);
    });
  });

  describe('remove', () => {
    it('soft-deletes the post for its author', async () => {
      prisma.posts.findUnique.mockResolvedValue(ownedRow());

      await service.remove(POST_ID, AUTHOR);

      const args = prisma.posts.update.mock.calls[0][0];
      expect(args.where).toEqual({ post_id: POST_ID });
      expect(args.data.status).toBe('deleted');
      // The post row stays, so its files stay too
      expect(storage.removePostFiles).not.toHaveBeenCalled();
    });

    it('lets the author delete a draft', async () => {
      prisma.posts.findUnique.mockResolvedValue(ownedRow({ status: 'draft' }));

      await service.remove(POST_ID, AUTHOR);

      expect(prisma.posts.update.mock.calls[0][0].data.status).toBe('deleted');
    });

    it("refuses to delete someone else's post", async () => {
      prisma.posts.findUnique.mockResolvedValue(ownedRow());

      await expect(service.remove(POST_ID, STRANGER)).rejects.toThrow(
        ForbiddenException,
      );
      expect(prisma.posts.update).not.toHaveBeenCalled();
    });

    it('reports an already deleted post as not found', async () => {
      prisma.posts.findUnique.mockResolvedValue(
        ownedRow({ status: 'deleted' }),
      );

      await expect(service.remove(POST_ID, AUTHOR)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('like', () => {
    it('saves a like and answers with the new count', async () => {
      prisma.posts.findUnique.mockResolvedValue({ status: 'published' });

      await expect(service.like(POST_ID, STRANGER)).resolves.toEqual({
        likes: 7,
        liked: true,
      });
      expect(prisma.post_votes.upsert).toHaveBeenCalledWith({
        where: { user_id_post_id: { user_id: STRANGER, post_id: POST_ID } },
        create: { user_id: STRANGER, post_id: POST_ID, value: 1 },
        update: { value: 1 },
      });
      expect(prisma.post_votes.count).toHaveBeenCalledWith({
        where: { post_id: POST_ID, value: { gt: 0 } },
      });
    });

    it.each(['draft', 'archived', 'deleted'])(
      'refuses a %s post as not found',
      async (status) => {
        prisma.posts.findUnique.mockResolvedValue({ status });

        await expect(service.like(POST_ID, STRANGER)).rejects.toBeInstanceOf(
          NotFoundException,
        );
        expect(prisma.post_votes.upsert).not.toHaveBeenCalled();
      },
    );

    it('refuses a post that does not exist', async () => {
      prisma.posts.findUnique.mockResolvedValue(null);

      await expect(service.like(POST_ID, STRANGER)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('unlike', () => {
    it("removes only the user's own like and answers with the new count", async () => {
      prisma.posts.findUnique.mockResolvedValue({ status: 'published' });

      await expect(service.unlike(POST_ID, STRANGER)).resolves.toEqual({
        likes: 7,
        liked: false,
      });
      expect(prisma.post_votes.deleteMany).toHaveBeenCalledWith({
        where: { user_id: STRANGER, post_id: POST_ID },
      });
    });

    it('refuses a post that is not published', async () => {
      prisma.posts.findUnique.mockResolvedValue({ status: 'draft' });

      await expect(service.unlike(POST_ID, STRANGER)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(prisma.post_votes.deleteMany).not.toHaveBeenCalled();
    });
  });
});
