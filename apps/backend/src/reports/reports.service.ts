import { BadRequestException, Injectable, NotFoundException, } from '@nestjs/common';
import { post_status } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateReportDto } from './dto/create-report.dto.js';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  // CREATE: submits a report against either a post or a user profile.
  async create(reporterId: string, dto: CreateReportDto) {
    const hasPost = !!dto.post_id;
    const hasUser = !!dto.reported_user_id;

    // A report must target exactly one post or one user.
    if (hasPost === hasUser) {
      throw new BadRequestException(
        'A report must target either a post or a user profile.',
      );
    }

    // Verify that the reported post exists and is published.
    if (dto.post_id) {
      const post = await this.prisma.posts.findUnique({
        where: { post_id: dto.post_id },
        select: { status: true },
      });

      if (!post || post.status !== post_status.published) {
        throw new NotFoundException('Post not found.');
      }
    }

    // Verify that the reported user exists.
    if (dto.reported_user_id) {
      const user = await this.prisma.users.findUnique({
        where: { id: dto.reported_user_id },
        select: { id: true },
      });

      if (!user) {
        throw new NotFoundException('User not found.');
      }
    }

    // Store multiple reasons and optional details in the existing reason column.
    const reason = JSON.stringify({
      reasons: dto.reasons,
      details: dto.details || null,
    });

    const report = await this.prisma.reports.create({
      data: {
        reporter_id: reporterId,
        post_id: dto.post_id,
        reported_user_id: dto.reported_user_id,
        reason,
      },
      select: {
        report_id: true,
        status: true,
        created_at: true,
      },
    });

    return report;
  }
}
