import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { PrismaService } from '../prisma/prisma.service.js';
import { CoursesService, MAX_PENDING_REQUESTS } from './courses.service.js';
import { RequestCourseDto } from './dto/request-course.dto.js';

describe('CoursesService', () => {
  it('only asks for verified courses, sorted by code', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const service = new CoursesService({
      courses: { findMany },
    } as unknown as PrismaService);

    await service.findVerified();

    const args = findMany.mock.calls[0][0];
    expect(args.where).toEqual({ is_verified: true });
    expect(args.orderBy).toEqual({ code: 'asc' });
  });

  it('returns each course with its college', async () => {
    const findMany = vi.fn().mockResolvedValue([
      {
        course_id: 1,
        code: 'STSWENG',
        name: 'Software Engineering',
        colleges: { college_id: 2, name: 'College of Computer Studies' },
      },
    ]);
    const service = new CoursesService({
      courses: { findMany },
    } as unknown as PrismaService);

    await expect(service.findVerified()).resolves.toEqual([
      {
        course_id: 1,
        code: 'STSWENG',
        name: 'Software Engineering',
        college: { college_id: 2, name: 'College of Computer Studies' },
      },
    ]);
  });
});

const STUDENT = '11111111-1111-4111-8111-111111111111';

function createPrismaMock() {
  return {
    colleges: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue({ college_id: 3 }),
    },
    courses: {
      findMany: vi.fn().mockResolvedValue([]),
      findFirst: vi.fn().mockResolvedValue(null),
      count: vi.fn().mockResolvedValue(0),
      create: vi.fn().mockResolvedValue({
        course_id: 9,
        code: 'CSALGCM',
        name: 'Algorithms',
        is_verified: false,
      }),
    },
  };
}

describe('CoursesService.requestCourse', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let service: CoursesService;
  const request = { code: 'CSALGCM', name: 'Algorithms', college_id: 3 };

  beforeEach(() => {
    prisma = createPrismaMock();
    service = new CoursesService(prisma as unknown as PrismaService);
  });

  it('saves the course unverified, created by the student', async () => {
    const result = await service.requestCourse(STUDENT, request);

    expect(prisma.courses.create.mock.calls[0][0].data).toEqual({
      code: 'CSALGCM',
      name: 'Algorithms',
      college_id: 3,
      is_verified: false,
      created_by: STUDENT,
    });
    expect(result.is_verified).toBe(false);
  });

  it('checks the code against existing courses regardless of capitals', async () => {
    await service.requestCourse(STUDENT, request);

    expect(prisma.courses.findFirst.mock.calls[0][0].where).toEqual({
      code: { equals: 'CSALGCM', mode: 'insensitive' },
    });
  });

  it('answers 409 when the course already exists', async () => {
    prisma.courses.findFirst.mockResolvedValue({ is_verified: true });

    await expect(service.requestCourse(STUDENT, request)).rejects.toThrow(
      /already exists/,
    );
    expect(prisma.courses.create).not.toHaveBeenCalled();
  });

  it('answers 409 when the course is already waiting for review', async () => {
    prisma.courses.findFirst.mockResolvedValue({ is_verified: false });

    await expect(service.requestCourse(STUDENT, request)).rejects.toThrow(
      /waiting for admin review/,
    );
  });

  it('points to the new course when the code was merged', async () => {
    prisma.courses.findFirst.mockResolvedValue({
      is_verified: false,
      merged_courses: [{ merged_course_name: 'CSADPRG' }],
    });

    await expect(service.requestCourse(STUDENT, request)).rejects.toThrow(
      /merged into CSADPRG/,
    );
    expect(prisma.courses.create).not.toHaveBeenCalled();
  });

  it('rejects a college that does not exist', async () => {
    prisma.colleges.findUnique.mockResolvedValue(null);

    await expect(service.requestCourse(STUDENT, request)).rejects.toThrow(
      /choose a college/,
    );
    expect(prisma.courses.create).not.toHaveBeenCalled();
  });

  it(`allows at most ${MAX_PENDING_REQUESTS} pending requests per student`, async () => {
    prisma.courses.count.mockResolvedValue(MAX_PENDING_REQUESTS);

    await expect(service.requestCourse(STUDENT, request)).rejects.toThrow(
      /waiting for review/,
    );
    expect(prisma.courses.count.mock.calls[0][0].where).toEqual({
      created_by: STUDENT,
      is_verified: false,
    });
    expect(prisma.courses.create).not.toHaveBeenCalled();
  });
});

describe('RequestCourseDto', () => {
  async function check(payload: Record<string, unknown>) {
    const instance = plainToInstance(RequestCourseDto, payload);
    const errors = await validate(instance, { whitelist: true });
    return { instance, invalid: errors.map((error) => error.property) };
  }

  it('trims and capitalizes the code, trims the name, reads the college as a number', async () => {
    const { instance, invalid } = await check({
      code: '  csalgcm ',
      name: '  Algorithms  ',
      college_id: '3',
    });

    expect(invalid).toEqual([]);
    expect(instance).toMatchObject({
      code: 'CSALGCM',
      name: 'Algorithms',
      college_id: 3,
    });
  });

  it.each(['', 'A', 'CS 101', 'CS_101', 'X'.repeat(21)])(
    'rejects the code %j',
    async (code) => {
      const { invalid } = await check({ code, name: 'x', college_id: 1 });
      expect(invalid).toEqual(['code']);
    },
  );

  it('accepts dashes and digits in the code', async () => {
    const { invalid } = await check({ code: 'GE-ETH1', name: 'x', college_id: 1 });
    expect(invalid).toEqual([]);
  });

  it('needs a name and a college', async () => {
    const { invalid } = await check({ code: 'CSALGCM', name: '   ' });
    expect(invalid.sort()).toEqual(['college_id', 'name']);
  });
});
