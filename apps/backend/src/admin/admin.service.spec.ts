import type { PrismaService } from '../prisma/prisma.service.js';
import { AdminService } from './admin.service.js';

/** A Prisma stub whose $transaction runs the callback on the same stub. */
function makePrisma() {
  const prisma = {
    courses: {
      findUnique: vi
        .fn()
        .mockResolvedValue({ course_id: 1, code: 'CCPROG3', name: 'Programming 3', college_id: 4 }),
      findFirst: vi.fn().mockResolvedValue(null),
      count: vi.fn().mockResolvedValue(3),
      create: vi.fn().mockResolvedValue({ course_id: 99 }),
      update: vi.fn().mockResolvedValue({}),
      delete: vi.fn(),
    },
    merged_courses: {
      count: vi.fn().mockResolvedValue(0),
      createMany: vi.fn().mockResolvedValue({ count: 3 }),
    },
    posts: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
    user_courses: {
      findMany: vi.fn().mockResolvedValue([{ user_id: 'u1' }]),
      createMany: vi.fn().mockResolvedValue({ count: 1 }),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    $transaction: vi.fn(),
  };
  prisma.$transaction.mockImplementation((run: (tx: unknown) => unknown) =>
    run(prisma),
  );
  return prisma;
}

const ADMIN = { id: 'admin-1', name: 'Admin' } as never;
const MERGE = { targetId: 1, sourceIds: [2, 3], code: 'csadprg' };

function makeService(prisma = makePrisma()) {
  const service = new AdminService(prisma as unknown as PrismaService);
  vi.spyOn(service, 'listCourses').mockResolvedValue([]);
  return { prisma, service };
}

describe('AdminService.mergeCourses', () => {
  it('creates a new verified course from the base course', async () => {
    const { prisma, service } = makeService();

    await service.mergeCourses(ADMIN, MERGE);

    expect(prisma.courses.create).toHaveBeenCalledWith({
      data: {
        code: 'CSADPRG',
        name: 'Programming 3',
        college_id: 4,
        is_verified: true,
        created_by: 'admin-1',
      },
      select: { course_id: true },
    });
  });

  it('uses the given name for the new course', async () => {
    const { prisma, service } = makeService();

    await service.mergeCourses(ADMIN, { ...MERGE, name: 'Advanced Programming' });

    expect(prisma.courses.create.mock.calls[0][0].data.name).toBe(
      'Advanced Programming',
    );
  });

  it('moves the notes of every merged course to the new course', async () => {
    const { prisma, service } = makeService();

    await service.mergeCourses(ADMIN, MERGE);

    for (const id of [1, 2, 3]) {
      expect(prisma.posts.updateMany).toHaveBeenCalledWith({
        where: { course_id: id },
        data: { course_id: 99 },
      });
    }
  });

  it('moves students to the new course', async () => {
    const { prisma, service } = makeService();

    await service.mergeCourses(ADMIN, MERGE);

    expect(prisma.user_courses.createMany).toHaveBeenCalledWith({
      data: [{ user_id: 'u1', course_id: 99 }],
      skipDuplicates: true,
    });
    expect(prisma.user_courses.deleteMany).toHaveBeenCalledWith({
      where: { course_id: 2 },
    });
  });

  it('keeps the old courses but sets them to unverified', async () => {
    const { prisma, service } = makeService();

    await service.mergeCourses(ADMIN, MERGE);

    expect(prisma.courses.delete).not.toHaveBeenCalled();
    for (const id of [1, 2, 3]) {
      expect(prisma.courses.update).toHaveBeenCalledWith({
        where: { course_id: id },
        data: { is_verified: false },
      });
    }
  });

  it('records each old course in merged_courses with the new code', async () => {
    const { prisma, service } = makeService();

    await service.mergeCourses(ADMIN, MERGE);

    expect(prisma.merged_courses.createMany).toHaveBeenCalledWith({
      data: [1, 2, 3].map((id) => ({
        original_courses: id,
        merged_course_name: 'CSADPRG',
      })),
    });
  });

  it('needs at least two courses', async () => {
    const { service } = makeService();

    await expect(
      service.mergeCourses(ADMIN, { ...MERGE, sourceIds: [1] }),
    ).rejects.toThrow('Pick at least two courses to merge.');
  });

  it('rejects a code that is already used', async () => {
    const prisma = makePrisma();
    prisma.courses.findFirst.mockResolvedValue({ course_id: 7 });
    const { service } = makeService(prisma);

    await expect(service.mergeCourses(ADMIN, MERGE)).rejects.toThrow(
      'A course with this code already exists.',
    );
    expect(prisma.courses.create).not.toHaveBeenCalled();
  });

  it('rejects courses that were already merged', async () => {
    const prisma = makePrisma();
    prisma.merged_courses.count.mockResolvedValue(1);
    const { service } = makeService(prisma);

    await expect(service.mergeCourses(ADMIN, MERGE)).rejects.toThrow(
      'One of these courses was already merged.',
    );
    expect(prisma.courses.create).not.toHaveBeenCalled();
  });
});
