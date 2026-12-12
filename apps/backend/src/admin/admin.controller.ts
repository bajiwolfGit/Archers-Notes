import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';

import { Admin } from './admin-actor.decorator.js';
import { AdminGuard, type AdminActor } from './admin.guard.js';
import { AdminService } from './admin.service.js';
import {
  DeleteCourseQueryDto,
  MergeCoursesDto,
  SaveCourseDto,
  SetCourseStatusDto,
  SetNoteStatusDto,
  UpdateReportsDto,
} from './dto/admin.dto.js';

// Every route here is admins-only (role checked in the database).
@Controller('admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  // ---------- Overview ----------

  @Get('me')
  me(@Admin() admin: AdminActor) {
    return this.adminService.me(admin);
  }

  @Get('stats')
  stats() {
    return this.adminService.stats();
  }

  // ---------- Notes ----------
  // Create / edit use POST and PATCH /posts (admins may edit any note).

  @Get('notes')
  listNotes() {
    return this.adminService.listNotes();
  }

  @Get('notes/:id')
  getNote(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.getNote(id);
  }

  // Live / Hidden / Removed. "Removed" is the delete (soft, restorable).
  @Patch('notes/:id/status')
  setNoteStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetNoteStatusDto,
  ) {
    return this.adminService.setNoteStatus(id, dto);
  }

  // ---------- Reports (notes, comments and user profiles) ----------

  @Get('reports')
  listReports() {
    return this.adminService.listReports();
  }

  @Get('reports/:id')
  getReport(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.getReport(id);
  }

  @Patch('reports')
  updateReports(@Body() dto: UpdateReportsDto) {
    return this.adminService.updateReports(dto.ids, dto.status);
  }

  // ---------- History ----------

  @Get('history')
  history() {
    return this.adminService.history();
  }

  // ---------- Courses ----------

  @Get('colleges')
  listColleges() {
    return this.adminService.listColleges();
  }

  @Get('courses')
  listCourses() {
    return this.adminService.listCourses();
  }

  @Post('courses')
  createCourse(@Admin() admin: AdminActor, @Body() dto: SaveCourseDto) {
    return this.adminService.createCourse(admin, dto);
  }

  // Merge duplicate courses into a new verified course
  @Post('courses/merge')
  mergeCourses(@Admin() admin: AdminActor, @Body() dto: MergeCoursesDto) {
    return this.adminService.mergeCourses(admin, dto);
  }

  @Patch('courses/:id')
  updateCourse(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SaveCourseDto,
  ) {
    return this.adminService.updateCourse(id, dto);
  }

  // Verify a pending course, or send it back to pending
  @Patch('courses/:id/status')
  setCourseStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SetCourseStatusDto,
  ) {
    return this.adminService.setCourseStatus(id, dto.status);
  }

  // DELETE /admin/courses/12?moveTo=7 moves notes and students to course 7
  @Delete('courses/:id')
  deleteCourse(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: DeleteCourseQueryDto,
  ) {
    return this.adminService.deleteCourse(id, query.moveTo);
  }
}
