import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { post_status, Prisma } from '../generated/prisma/client.js';
import { postSelectFor, toPostResponse } from '../posts/post-response.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AdminActor } from './admin.guard.js';
import {
  MergeCoursesDto,
  NoteStatusLabel,
  ReportStatusLabel,
  SaveCourseDto,
  SetNoteStatusDto,
} from './dto/admin.dto.js';

const LIST_LIMIT = 500;
const DAY_MS = 24 * 60 * 60 * 1000;

// reports.status values (column is a plain string, default "open")
const OPEN_REPORT_STATUSES = ['open', 'in_review'];

const REPORT_STATUS_LABEL: Record<string, string> = {
  open: 'Open',
  in_review: 'In Review',
  resolved: 'Resolved',
  dismissed: 'Dismissed',
};

const REPORT_STATUS_TO_DB: Record<ReportStatusLabel, string> = {
  Open: 'open',
  'In Review': 'in_review',
  Resolved: 'resolved',
  Dismissed: 'dismissed',
};

const NOTE_STATUS_TO_DB: Record<NoteStatusLabel, post_status> = {
  Live: post_status.published,
  Hidden: post_status.archived,
  Removed: post_status.deleted,
};

function noteStatusLabel(status: post_status): string {
  switch (status) {
    case post_status.published:
      return 'Live';
    case post_status.archived:
      return 'Hidden';
    case post_status.deleted:
      return 'Removed';
    case post_status.pending_review:
      return 'In Review';
    default:
      return 'Draft';
  }
}

/** reports.reason holds JSON {reasons, details}; older rows hold plain text. */
function parseReason(raw: string): { reason: string; details: string } {
  try {
    const parsed = JSON.parse(raw) as { reasons?: unknown; details?: unknown };

    if (parsed && Array.isArray(parsed.reasons)) {
      return {
        reason: parsed.reasons.map(String).join(', '),
        details: typeof parsed.details === 'string' ? parsed.details : '',
      };
    }
  } catch {
    // Not JSON
  }

  return { reason: raw, details: '' };
}

// What a report row needs: reporter, and the note, comment or user reported
const reportSelect = {
  report_id: true,
  reason: true,
  status: true,
  created_at: true,
  post_id: true,
  comment_id: true,
  reported_user_id: true,
  users: { select: { id: true, name: true } },
  posts: {
    select: {
      post_id: true,
      header: true,
      status: true,
      users: { select: { id: true, name: true } },
    },
  },
  comments: {
    select: {
      comment_id: true,
      body: true,
      deleted_at: true,
      post_id: true,
      posts: { select: { header: true } },
      users: { select: { id: true, name: true } },
    },
  },
  reported_user: {
    select: { id: true, name: true, username: true, avatar_url: true },
  },
} satisfies Prisma.reportsSelect;

type ReportRow = Prisma.reportsGetPayload<{ select: typeof reportSelect }>;

/** A report as the admin Reports pages show it. */
function toAdminReport(row: ReportRow) {
  const { reason, details } = parseReason(row.reason);

  let targetType: 'Note' | 'Comment' | 'User';
  let contentTitle: string;
  let contentStatus: string | null = null;
  let author: { id: string; name: string } | null = null;
  let postId: string | null = null;

  if (row.comment_id) {
    targetType = 'Comment';
    contentTitle = row.comments
      ? `Comment on "${row.comments.posts.header}"`
      : 'Comment';
    contentStatus = row.comments?.deleted_at ? 'Removed' : 'Live';
    author = row.comments?.users ?? null;
    postId = row.comments?.post_id ?? null;
  } else if (row.post_id) {
    targetType = 'Note';
    contentTitle = row.posts?.header ?? 'Note';
    contentStatus = row.posts ? noteStatusLabel(row.posts.status) : null;
    author = row.posts?.users ?? null;
    postId = row.post_id;
  } else {
    targetType = 'User';
    contentTitle = row.reported_user
      ? `${row.reported_user.name}'s profile`
      : 'User profile';
    author = row.reported_user
      ? { id: row.reported_user.id, name: row.reported_user.name }
      : null;
  }

  return {
    id: row.report_id,
    targetType,
    contentTitle,
    contentStatus,
    postId,
    commentId: row.comment_id,
    commentText: row.comments?.body ?? null,
    reportedUser: row.reported_user,
    // The person responsible for the content (or the reported user)
    authorId: author?.id ?? null,
    authorName: author?.name ?? 'Deleted user',
    reason,
    details,
    reporterId: row.users.id,
    reporterName: row.users.name,
    createdAt: row.created_at.toISOString(),
    status: REPORT_STATUS_LABEL[row.status] ?? row.status,
  };
}

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  // ================= Overview =================

  me(admin: AdminActor) {
    return admin;
  }

  async stats() {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const [flaggedNotes, openReports, notesPostedToday, pendingCourses, newUsers] =
      await Promise.all([
        this.prisma.posts.count({
          where: {
            status: post_status.published,
            reports: { some: { status: { in: OPEN_REPORT_STATUSES } } },
          },
        }),
        this.prisma.reports.count({
          where: { status: { in: OPEN_REPORT_STATUSES } },
        }),
        this.prisma.posts.count({
          where: {
            status: post_status.published,
            created_at: { gte: startOfDay },
          },
        }),
        // Merged courses are unverified on purpose, so they are not pending
        this.prisma.courses.count({
          where: { is_verified: false, merged_courses: { none: {} } },
        }),
        this.prisma.users.count({
          where: { created_at: { gte: new Date(Date.now() - 7 * DAY_MS) } },
        }),
      ]);

    return { flaggedNotes, openReports, notesPostedToday, pendingCourses, newUsers };
  }

  // ================= Notes =================

  /** Every note except drafts, with its open report count. */
  async listNotes() {
    const rows = await this.prisma.posts.findMany({
      where: { status: { not: post_status.draft } },
      orderBy: { created_at: 'desc' },
      take: LIST_LIMIT,
      select: {
        ...postSelectFor(),
        _count: {
          select: {
            comments: true,
            post_votes: { where: { value: { gt: 0 } } },
            reports: { where: { status: { in: OPEN_REPORT_STATUSES } } },
          },
        },
      },
    });

    return rows.map((row) => ({
      id: row.post_id,
      title: row.header,
      content: row.body ?? '',
      author: { id: row.users.id, name: row.users.name },
      course: row.courses.code,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString(),
      likes: row._count.post_votes,
      comments: row._count.comments,
      attachments: row.post_files.length,
      status: noteStatusLabel(row.status),
      openReports: row._count.reports,
    }));
  }

  private async listNoteReports(postId: string) {
    const rows = await this.prisma.reports.findMany({
      where: { post_id: postId },
      orderBy: { created_at: 'desc' },
      select: {
        report_id: true,
        reason: true,
        status: true,
        created_at: true,
        users: { select: { id: true, name: true } },
      },
    });

    return rows.map((row) => ({
      id: row.report_id,
      ...parseReason(row.reason),
      reporter: row.users.name,
      createdAt: row.created_at.toISOString(),
      status: REPORT_STATUS_LABEL[row.status] ?? row.status,
    }));
  }

  /** One note in any status except draft, with its reports. */
  async getNote(id: string) {
    const row = await this.prisma.posts.findUnique({
      where: { post_id: id },
      select: postSelectFor(),
    });

    if (!row || row.status === post_status.draft) {
      throw new NotFoundException('Note not found.');
    }

    return {
      post: toPostResponse(row),
      moderationStatus: noteStatusLabel(row.status),
      reports: await this.listNoteReports(id),
    };
  }

  // Creating and editing notes goes through the normal /posts endpoints:
  // admins pass the ownership check there (see PostsService.findOwnedPost).

  /** Live / Hidden / Removed (soft delete, can be restored). */
  async setNoteStatus(id: string, dto: SetNoteStatusDto) {
    const post = await this.prisma.posts.findUnique({
      where: { post_id: id },
      select: { status: true },
    });

    if (!post || post.status === post_status.draft) {
      throw new NotFoundException('Note not found.');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.posts.update({
        where: { post_id: id },
        // updated_at is left alone: History's "last edited" means content edits
        data: { status: NOTE_STATUS_TO_DB[dto.status] },
      });

      if (dto.closeReports) {
        await tx.reports.updateMany({
          where: { post_id: id, status: { in: OPEN_REPORT_STATUSES } },
          // Approving (Live) means the reports did not hold up
          data: { status: dto.status === 'Live' ? 'dismissed' : 'resolved' },
        });
      }
    });

    return this.getNote(id);
  }

  // ================= Reports =================

  /** Every report: notes, comments and user profiles, newest first. */
  async listReports() {
    const rows = await this.prisma.reports.findMany({
      orderBy: { created_at: 'desc' },
      take: LIST_LIMIT,
      select: reportSelect,
    });

    return rows.map(toAdminReport);
  }

  async getReport(id: string) {
    const row = await this.prisma.reports.findUnique({
      where: { report_id: id },
      select: reportSelect,
    });

    if (!row) throw new NotFoundException('Report not found.');

    return toAdminReport(row);
  }

  /** Open / In Review / Resolved / Dismissed, for one or many reports. */
  async updateReports(ids: string[], status: ReportStatusLabel) {
    const { count } = await this.prisma.reports.updateMany({
      where: { report_id: { in: ids } },
      data: { status: REPORT_STATUS_TO_DB[status] },
    });

    if (count !== new Set(ids).size) {
      throw new NotFoundException('One or more reports were not found.');
    }

    return this.listReports();
  }

  // ================= History =================

  /** Who made which post and when, newest activity first. Drafts are private. */
  async history() {
    const rows = await this.prisma.posts.findMany({
      where: { status: { not: post_status.draft } },
      orderBy: { updated_at: 'desc' },
      take: LIST_LIMIT,
      select: {
        post_id: true,
        header: true,
        status: true,
        created_at: true,
        updated_at: true,
        courses: { select: { code: true } },
        users: { select: { id: true, name: true, username: true } },
      },
    });

    return rows.map((row) => ({
      id: row.post_id,
      title: row.header,
      author: row.users,
      course: row.courses.code,
      status: noteStatusLabel(row.status),
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString(),
      // updated_at is set on every save; a gap of over a minute means an edit
      edited: row.updated_at.getTime() - row.created_at.getTime() > 60_000,
    }));
  }

  // ================= Courses =================

  async listColleges() {
    return this.prisma.colleges.findMany({
      orderBy: { name: 'asc' },
      select: { college_id: true, name: true },
    });
  }

  async listCourses() {
    const rows = await this.prisma.courses.findMany({
      orderBy: { code: 'asc' },
      select: {
        course_id: true,
        code: true,
        name: true,
        is_verified: true,
        college_id: true,
        colleges: { select: { name: true } },
        users: { select: { id: true, name: true } },
        merged_courses: {
          select: { merged_course_name: true },
          orderBy: { created_at: 'desc' },
          take: 1,
        },
        _count: {
          select: {
            posts: { where: { status: { not: post_status.deleted } } },
            user_courses: true,
          },
        },
      },
    });

    return rows.map((row) => ({
      id: row.course_id,
      code: row.code,
      name: row.name,
      college: row.colleges.name,
      collegeId: row.college_id,
      status: row.is_verified ? 'Verified' : 'Pending',
      createdBy: row.users?.name ?? null,
      notes: row._count.posts,
      students: row._count.user_courses,
      // Code of the course this one was merged into, if any
      mergedInto: row.merged_courses[0]?.merged_course_name ?? null,
    }));
  }

  private async resolveCollege(name: string) {
    const college = await this.prisma.colleges.findFirst({
      where: { name: { equals: name, mode: 'insensitive' } },
      select: { college_id: true },
    });

    if (!college) {
      throw new BadRequestException(`Unknown college "${name}".`);
    }

    return college.college_id;
  }

  private async ensureCodeFree(code: string, exceptId?: number) {
    const existing = await this.prisma.courses.findFirst({
      where: { code: { equals: code, mode: 'insensitive' } },
      select: { course_id: true },
    });

    if (existing && existing.course_id !== exceptId) {
      throw new ConflictException('A course with this code already exists.');
    }
  }

  private async findCourseOrThrow(id: number) {
    const course = await this.prisma.courses.findUnique({
      where: { course_id: id },
      select: { course_id: true, code: true },
    });

    if (!course) throw new NotFoundException('Course not found.');

    return course;
  }

  /** Courses added by an admin are verified straight away. */
  async createCourse(admin: AdminActor, dto: SaveCourseDto) {
    const code = dto.code.toUpperCase();
    await this.ensureCodeFree(code);

    await this.prisma.courses.create({
      data: {
        code,
        name: dto.name,
        college_id: await this.resolveCollege(dto.college),
        is_verified: true,
        created_by: admin.id,
      },
    });

    return this.listCourses();
  }

  async updateCourse(id: number, dto: SaveCourseDto) {
    await this.findCourseOrThrow(id);
    const code = dto.code.toUpperCase();
    await this.ensureCodeFree(code, id);

    await this.prisma.courses.update({
      where: { course_id: id },
      data: {
        code,
        name: dto.name,
        college_id: await this.resolveCollege(dto.college),
      },
    });

    return this.listCourses();
  }

  /** Verified courses can be picked when posting; pending ones cannot. */
  async setCourseStatus(id: number, status: 'Verified' | 'Pending') {
    await this.findCourseOrThrow(id);

    await this.prisma.courses.update({
      where: { course_id: id },
      data: { is_verified: status === 'Verified' },
    });

    return this.listCourses();
  }

  /** Moves notes and students from one course to another. */
  private async moveCourseContent(
    tx: Prisma.TransactionClient,
    fromId: number,
    toId: number,
  ) {
    await tx.posts.updateMany({
      where: { course_id: fromId },
      data: { course_id: toId },
    });

    const students = await tx.user_courses.findMany({
      where: { course_id: fromId },
      select: { user_id: true },
    });

    if (students.length > 0) {
      await tx.user_courses.createMany({
        data: students.map(({ user_id }) => ({ user_id, course_id: toId })),
        skipDuplicates: true,
      });
    }
  }

  /**
   * Merges courses into a NEW verified course with the given code. It takes
   * the base course's college (and name, unless one is given). Notes and
   * students of every selected course move to it. The selected courses are
   * kept as unverified, so only admins see them, and each gets a
   * merged_courses row holding the new code.
   */
  async mergeCourses(admin: AdminActor, dto: MergeCoursesDto) {
    const base = await this.prisma.courses.findUnique({
      where: { course_id: dto.targetId },
      select: { name: true, college_id: true },
    });

    if (!base) throw new NotFoundException('Course not found.');

    const ids = [...new Set([dto.targetId, ...dto.sourceIds])];

    if (ids.length < 2) {
      throw new BadRequestException('Pick at least two courses to merge.');
    }

    const found = await this.prisma.courses.count({
      where: { course_id: { in: ids } },
    });

    if (found !== ids.length) {
      throw new NotFoundException('One or more courses were not found.');
    }

    const alreadyMerged = await this.prisma.merged_courses.count({
      where: { original_courses: { in: ids } },
    });

    if (alreadyMerged > 0) {
      throw new BadRequestException('One of these courses was already merged.');
    }

    const code = dto.code.toUpperCase();
    await this.ensureCodeFree(code);

    try {
      await this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
        const merged = await tx.courses.create({
          data: {
            code,
            name: dto.name ?? base.name,
            college_id: base.college_id,
            is_verified: true,
            created_by: admin.id,
          },
          select: { course_id: true },
        });

        for (const id of ids) {
          await this.moveCourseContent(tx, id, merged.course_id);
          await tx.user_courses.deleteMany({ where: { course_id: id } });
          await tx.courses.update({
            where: { course_id: id },
            data: { is_verified: false },
          });
        }

        await tx.merged_courses.createMany({
          data: ids.map((id) => ({
            original_courses: id,
            merged_course_name: code,
          })),
        });
      });
    } catch (error) {
      // Another course took the code in the meantime
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('A course with this code already exists.');
      }
      throw error;
    }

    return this.listCourses();
  }

  /**
   * Deletes a course (e.g. rejecting a pending one). Its notes and students
   * move to `moveTo` first; a course with notes needs one.
   */
  async deleteCourse(id: number, moveTo?: number) {
    await this.findCourseOrThrow(id);

    if (moveTo === id) {
      throw new BadRequestException('Pick a different course to move notes to.');
    }

    const noteCount = await this.prisma.posts.count({ where: { course_id: id } });

    if (moveTo !== undefined) {
      await this.findCourseOrThrow(moveTo);
    } else if (noteCount > 0) {
      throw new BadRequestException(
        'This course has notes. Move them to another course first.',
      );
    }

    await this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      if (moveTo !== undefined) {
        await this.moveCourseContent(tx, id, moveTo);
      }

      await tx.user_courses.deleteMany({ where: { course_id: id } });
      await tx.courses.delete({ where: { course_id: id } });
    });

    return this.listCourses();
  }
}
