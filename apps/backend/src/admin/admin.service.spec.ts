import { Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { AdminService } from './admin.service.js';

const admin = { id: 'admin-1', name: 'Admin' };

/** A Prisma stub whose $transaction runs the callback on the same stub. */
function makePrisma() {
  const prisma = {
    courses: {
      findUnique: vi
        .fn()
        .mockResolvedValue({ name: 'Programming 3', college_id: 4 }),
      findFirst: vi.fn().mockResolvedValue(null),
      count: vi.fn().mockResolvedValue(2),
      create: vi.fn().mockResolvedValue({ course_id: 10 }),
      update: vi.fn().mockResolvedValue({}),
      delete: vi.fn(),
    },
    merged_courses: {
      count: vi.fn().mockResolvedValue(0),
      createMany: vi.fn().mockResolvedValue({ count: 2 }),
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

function makeService(prisma = makePrisma()) {
  const service = new AdminService(prisma as unknown as PrismaService);
  vi.spyOn(service, 'listCourses').mockResolvedValue([]);
  return service;
}

describe('AdminService.mergeCourses', () => {
  it('creates a new verified course from the base course', async () => {
    const prisma = makePrisma();

    await makeService(prisma).mergeCourses(admin, {
      targetId: 1,
      sourceIds: [2],
      code: 'ccprog3x',
    });

    expect(prisma.courses.create).toHaveBeenCalledWith({
      data: {
        code: 'CCPROG3X',
        name: 'Programming 3',
        college_id: 4,
        is_verified: true,
        created_by: 'admin-1',
      },
      select: { course_id: true },
    });
  });

  it('uses the given name for the new course', async () => {
    const prisma = makePrisma();

    await makeService(prisma).mergeCourses(admin, {
      targetId: 1,
      sourceIds: [2],
      code: 'NEW1',
      name: 'Better Name',
    });

    expect(prisma.courses.create.mock.calls[0][0].data.name).toBe(
      'Better Name',
    );
  });

  it('moves every selected course to the new one and unverifies them', async () => {
    const prisma = makePrisma();

    await makeService(prisma).mergeCourses(admin, {
      targetId: 1,
      sourceIds: [2],
      code: 'NEW1',
    });

    for (const id of [1, 2]) {
      expect(prisma.posts.updateMany).toHaveBeenCalledWith({
        where: { course_id: id },
        data: { course_id: 10 },
      });
      expect(prisma.user_courses.deleteMany).toHaveBeenCalledWith({
        where: { course_id: id },
      });
      expect(prisma.courses.update).toHaveBeenCalledWith({
        where: { course_id: id },
        data: { is_verified: false },
      });
    }
    expect(prisma.user_courses.createMany).toHaveBeenCalledWith({
      data: [{ user_id: 'u1', course_id: 10 }],
      skipDuplicates: true,
    });
    expect(prisma.courses.delete).not.toHaveBeenCalled();
  });

  it('records the merged courses', async () => {
    const prisma = makePrisma();

    await makeService(prisma).mergeCourses(admin, {
      targetId: 1,
      sourceIds: [2],
      code: 'NEW1',
    });

    expect(prisma.merged_courses.createMany).toHaveBeenCalledWith({
      data: [
        { merged_course_id: 1, merged_into_id: 10, merged_by: 'admin-1' },
        { merged_course_id: 2, merged_into_id: 10, merged_by: 'admin-1' },
      ],
    });
  });

  it('needs at least two different courses', async () => {
    await expect(
      makeService().mergeCourses(admin, {
        targetId: 1,
        sourceIds: [1],
        code: 'NEW1',
      }),
    ).rejects.toThrow('Pick at least two courses to merge.');
  });

  it('refuses a code that is already used', async () => {
    const prisma = makePrisma();
    prisma.courses.findFirst.mockResolvedValue({ course_id: 5 });

    await expect(
      makeService(prisma).mergeCourses(admin, {
        targetId: 1,
        sourceIds: [2],
        code: 'CCPROG3',
      }),
    ).rejects.toThrow('A course with this code already exists.');
    expect(prisma.courses.create).not.toHaveBeenCalled();
  });

  it('turns a code race into a conflict', async () => {
    const prisma = makePrisma();
    prisma.courses.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('dup', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );

    await expect(
      makeService(prisma).mergeCourses(admin, {
        targetId: 1,
        sourceIds: [2],
        code: 'NEW1',
      }),
    ).rejects.toThrow('A course with this code already exists.');
  });

  it('refuses courses that were already merged', async () => {
    const prisma = makePrisma();
    prisma.merged_courses.count.mockResolvedValue(1);

    await expect(
      makeService(prisma).mergeCourses(admin, {
        targetId: 1,
        sourceIds: [2],
        code: 'NEW1',
      }),
    ).rejects.toThrow('One of these courses was already merged.');
  });
});
