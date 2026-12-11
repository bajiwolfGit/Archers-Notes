import { Body, Controller, Get, Post } from '@nestjs/common';
import {
  AllowAnonymous,
  CurrentUser,
  type AuthUser,
} from '@nestm/better-auth';
import type { auth } from '../auth.js';
import { CoursesService } from './courses.service.js';
import { RequestCourseDto } from './dto/request-course.dto.js';

type LoggedInUser = AuthUser<typeof auth>;

// Routes are login-only unless marked otherwise
@Controller('courses')
export class CoursesController {
  constructor(private readonly coursesService: CoursesService) {}

  // Every course, verified or not
  @Get()
  getAllCourses() {
    return this.coursesService.getAllCourses();
  }

  // Verified courses only: the course dropdown when posting a note, course
  // search, and the course pickers
  @Get('verified')
  @AllowAnonymous()
  findVerified() {
    return this.coursesService.findVerified();
  }

  // Colleges, for the "Add a Course" form
  @Get('colleges')
  listColleges() {
    return this.coursesService.listColleges();
  }

  // Ask for a new course. It is saved unverified until an admin verifies it.
  @Post()
  requestCourse(
    @CurrentUser() user: LoggedInUser,
    @Body() dto: RequestCourseDto,
  ) {
    return this.coursesService.requestCourse(user.id, dto);
  }
}
