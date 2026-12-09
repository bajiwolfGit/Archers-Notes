import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  // Getting the reports
  async getReports() {
    return this.prisma.reports.findMany({
      select: {
        report_id: true,
        reporter_id: true,
        reported_user_id: true,
        post_id: true,
        reason: true,
        created_at: true,
        status: true,
      },
      orderBy: {
        report_id: 'asc',
      },
    });
  }



}
