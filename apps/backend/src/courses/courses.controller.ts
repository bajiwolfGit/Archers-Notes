import { Controller, Get } from '@nestjs/common';
import { AllowAnonymous } from '@nestm/better-auth';
import { CoursesService } from './courses.service.js';

@Controller('courses')
export class CoursesController {
  constructor(private readonly coursesService: CoursesService) {}

  // Every course, verified or not (used by the edit-profile course picker)
  @Get()
  getAllCourses() {
    return this.coursesService.getAllCourses();
  }

  // Verified courses only, for the course dropdown when posting a note
  @Get('verified')
  @AllowAnonymous()
  findVerified() {
    return this.coursesService.findVerified();
  }
}
