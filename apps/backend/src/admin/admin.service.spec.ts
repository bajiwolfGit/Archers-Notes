import type { PrismaService } from '../prisma/prisma.service.js';
import { AdminService } from './admin.service.js';

/** A Prisma stub whose $transaction runs the callback on the same stub. */
function makePrisma() {
  const prisma = {
    courses: {
      findUnique: vi.fn().mockResolvedValue({ course_id: 1, code: 'CCPROG3' }),
      count: vi.fn().mockResolvedValue(2),
      update: vi.fn().mockResolvedValue({}),
      delete: vi.fn(),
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

describe('AdminService.mergeCourses', () => {
  it('keeps merged courses but sets them back to unverified', async () => {
    const prisma = makePrisma();
    const service = new AdminService(prisma as unknown as PrismaService);
    vi.spyOn(service, 'listCourses').mockResolvedValue([]);

    await service.mergeCourses({ targetId: 1, sourceIds: [2, 3] });

    expect(prisma.courses.delete).not.toHaveBeenCalled();
    expect(prisma.courses.update).toHaveBeenCalledTimes(2);
    expect(prisma.courses.update).toHaveBeenCalledWith({
      where: { course_id: 2 },
      data: { is_verified: false },
    });
    expect(prisma.courses.update).toHaveBeenCalledWith({
      where: { course_id: 3 },
      data: { is_verified: false },
    });
  });

  it('moves notes and students to the kept course', async () => {
    const prisma = makePrisma();
    prisma.courses.count.mockResolvedValue(1);
    const service = new AdminService(prisma as unknown as PrismaService);
    vi.spyOn(service, 'listCourses').mockResolvedValue([]);

    await service.mergeCourses({ targetId: 1, sourceIds: [2] });

    expect(prisma.posts.updateMany).toHaveBeenCalledWith({
      where: { course_id: 2 },
      data: { course_id: 1 },
    });
    expect(prisma.user_courses.createMany).toHaveBeenCalledWith({
      data: [{ user_id: 'u1', course_id: 1 }],
      skipDuplicates: true,
    });
    // Removed from students' saved lists, since it is now unverified
    expect(prisma.user_courses.deleteMany).toHaveBeenCalledWith({
      where: { course_id: 2 },
    });
  });

  it('needs at least one other course', async () => {
    const service = new AdminService(makePrisma() as unknown as PrismaService);

    await expect(
      service.mergeCourses({ targetId: 1, sourceIds: [1] }),
    ).rejects.toThrow('Pick at least one other course to merge.');
  });
});
