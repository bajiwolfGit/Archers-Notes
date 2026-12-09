import { Controller, Get } from '@nestjs/common';
import { AllowAnonymous } from '@nestm/better-auth';
import { AdminService } from './admin.service.js';

@Controller('admin')
export class CoursesController {
  constructor(private readonly coursesService: AdminService) {}

  // Every course, verified or not (used by the edit-profile course picker)
  @Get()
  getReports() {
    return this.coursesService.getReports();
  }

  // Verified courses only, for the course dropdown when posting a note
  @Get('verified')
  @AllowAnonymous()
  findVerified() {
    return this.coursesService.findVerified();
  }
}
