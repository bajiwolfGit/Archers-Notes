import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RequestCourseDto } from './dto/request-course.dto.js';

// Most unverified courses one student may have waiting for review at once
export const MAX_PENDING_REQUESTS = 5;

@Injectable()
export class CoursesService {
  constructor(private readonly prisma: PrismaService) {}

  // Every course, verified or not
  async getAllCourses() {
    return this.prisma.courses.findMany({
      select: {
        course_id: true,
        code: true,
        name: true,
      },
      orderBy: {
        code: 'asc',
      },
    });
  }

  // Courses a post can be filed under. Unverified courses are left out so they
  // never reach the "Course" dropdown.
  async findVerified() {
    const courses = await this.prisma.courses.findMany({
      where: { is_verified: true },
      orderBy: { code: 'asc' },
      select: {
        course_id: true,
        code: true,
        name: true,
        colleges: { select: { college_id: true, name: true } },
      },
    });

    return courses.map(({ colleges, ...course }) => ({
      ...course,
      college: colleges,
    }));
  }

  // Colleges a new course can be filed under ("Add a Course" form)
  async listColleges() {
    return this.prisma.colleges.findMany({
      orderBy: { name: 'asc' },
      select: { college_id: true, name: true },
    });
  }

  // A student asks for a course that is not in the list yet. It is saved
  // unverified (shown as "Pending" on the admin Courses page) until an admin
  // verifies it; until then it cannot be saved or posted under.
  async requestCourse(userId: string, dto: RequestCourseDto) {
    const college = await this.prisma.colleges.findUnique({
      where: { college_id: dto.college_id },
      select: { college_id: true },
    });

    if (!college) {
      throw new BadRequestException('Please choose a college');
    }

    await this.ensureCodeFree(dto.code);

    const pending = await this.prisma.courses.count({
      where: { created_by: userId, is_verified: false },
    });

    if (pending >= MAX_PENDING_REQUESTS) {
      throw new BadRequestException(
        `You already have ${MAX_PENDING_REQUESTS} courses waiting for review. ` +
          'Please wait until an admin checks them.',
      );
    }

    try {
      return await this.prisma.courses.create({
        data: {
          code: dto.code,
          name: dto.name,
          college_id: dto.college_id,
          is_verified: false,
          created_by: userId,
        },
        select: { course_id: true, code: true, name: true, is_verified: true },
      });
    } catch (error) {
      // Someone added the same code a moment ago
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('This course already exists.');
      }
      throw error;
    }
  }

  // Course codes are unique regardless of capitals
  private async ensureCodeFree(code: string) {
    const existing = await this.prisma.courses.findFirst({
      where: { code: { equals: code, mode: 'insensitive' } },
      select: {
        is_verified: true,
        merged_courses: {
          select: { merged_course_name: true },
          orderBy: { created_at: 'desc' },
          take: 1,
        },
      },
    });

    if (!existing) return;

    const newCode = existing.merged_courses?.[0]?.merged_course_name;
    if (newCode) {
      throw new ConflictException(
        `This course was merged into ${newCode}. Search for ${newCode} to save it.`,
      );
    }

    throw new ConflictException(
      existing.is_verified
        ? 'This course already exists. Search for it to save it to your courses.'
        : 'This course was already requested and is waiting for admin review.',
    );
  }
}
