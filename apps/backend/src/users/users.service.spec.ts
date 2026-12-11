import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { SupabaseStorageService } from '../storage/supabase-storage.service.js';
import { UsersService } from './users.service.js';

const STUDENT = '11111111-1111-4111-8111-111111111111';

// Course-saving parts of UsersService (the sidebar's "Courses" list)
describe('UsersService courses', () => {
  let prisma: {
    courses: { findUnique: ReturnType<typeof vi.fn> };
    user_courses: {
      findMany: ReturnType<typeof vi.fn>;
      upsert: ReturnType<typeof vi.fn>;
      deleteMany: ReturnType<typeof vi.fn>;
    };
  };
  let service: UsersService;

  beforeEach(() => {
    prisma = {
      courses: { findUnique: vi.fn().mockResolvedValue({ is_verified: true }) },
      user_courses: {
        findMany: vi.fn().mockResolvedValue([]),
        upsert: vi.fn().mockResolvedValue({}),
        deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
    };
    service = new UsersService(
      prisma as unknown as PrismaService,
      {} as SupabaseStorageService,
    );
    // The full profile reload after a change is not what is tested here
    vi.spyOn(service, 'getProfile').mockResolvedValue({} as never);
  });

  it('lists the user’s courses by code', async () => {
    prisma.user_courses.findMany.mockResolvedValue([
      { courses: { course_id: 2, code: 'CCPROG3', name: 'Programming 3' } },
    ]);

    const result = await service.listCourses(STUDENT);

    const args = prisma.user_courses.findMany.mock.calls[0][0];
    expect(args.where).toEqual({ user_id: STUDENT });
    expect(args.orderBy).toEqual({ courses: { code: 'asc' } });
    expect(result).toEqual([
      { course_id: 2, code: 'CCPROG3', name: 'Programming 3' },
    ]);
  });

  it('saves a verified course once', async () => {
    await service.addCourse(STUDENT, 2);

    expect(prisma.user_courses.upsert).toHaveBeenCalledWith({
      where: { user_id_course_id: { user_id: STUDENT, course_id: 2 } },
      update: {},
      create: { user_id: STUDENT, course_id: 2 },
    });
  });

  it('does not save a course that is waiting for review', async () => {
    prisma.courses.findUnique.mockResolvedValue({ is_verified: false });

    await expect(service.addCourse(STUDENT, 2)).rejects.toThrow(
      BadRequestException,
    );
    expect(prisma.user_courses.upsert).not.toHaveBeenCalled();
  });

  it('answers 404 for a course that does not exist', async () => {
    prisma.courses.findUnique.mockResolvedValue(null);

    await expect(service.addCourse(STUDENT, 2)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('removes only the user’s own saved course', async () => {
    await service.removeCourse(STUDENT, 2);

    expect(prisma.user_courses.deleteMany).toHaveBeenCalledWith({
      where: { user_id: STUDENT, course_id: 2 },
    });
  });
});
