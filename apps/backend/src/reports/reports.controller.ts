import { Body, Controller, Post, } from '@nestjs/common';
import { CurrentUser, type AuthUser, } from '@nestm/better-auth';
import type { auth } from '../auth.js';
import { CreateReportDto } from './dto/create-report.dto.js';
import { ReportsService } from './reports.service.js';

type LoggedInUser = AuthUser<typeof auth>;

@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  // Submit a report. The reporter is identified through the authenticated session.
  @Post()
  create(
    @CurrentUser() user: LoggedInUser,
    @Body() dto: CreateReportDto,
  ) {
    return this.reportsService.create(user.id, dto);
  }
}
