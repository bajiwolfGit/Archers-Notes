import { Body, Controller, Get, Patch, Post, Delete, Query, Param, ParseIntPipe, ParseUUIDPipe, UploadedFile, UseInterceptors} from '@nestjs/common';
import { CurrentUser, type AuthUser } from '@nestm/better-auth';
import { auth } from '../auth.js';
import { UsersService } from './users.service.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { AddCourseDto } from './dto/add-course.dto.js';
import { FileInterceptor } from '@nestjs/platform-express';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  // Get the logged-in user's profile
  @Get('me')
  getMyProfile(@CurrentUser() user: AuthUser<typeof auth>) {
    return this.usersService.getProfile(user.id);
  }

  // Update the logged-in user's profile
  @Patch('me')
  updateMyProfile(
    @CurrentUser() user: AuthUser<typeof auth>,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.usersService.updateProfile(user.id, dto);
  }

  // The logged-in user's courses (sidebar "Courses" list), sorted by code
  @Get('me/courses')
  getMyCourses(@CurrentUser() user: AuthUser<typeof auth>) {
    return this.usersService.listCourses(user.id);
  }

  // Soft delete the logged-in user's account
  @Delete('me')
  deleteMyAccount(@CurrentUser() user: AuthUser<typeof auth>) {
    return this.usersService.deleteAccount(user.id);
  }

  // Add a course to the logged-in user's profile
  @Post('me/courses')
  addCourse(
    @CurrentUser() user: AuthUser<typeof auth>,
    @Body() dto: AddCourseDto,
  ) {
    return this.usersService.addCourse(user.id, dto.course_id);
  }

  // Remove a course from the logged-in user's profile
  @Delete('me/courses/:courseId')
  removeCourse(
    @CurrentUser() user: AuthUser<typeof auth>,
    @Param('courseId', ParseIntPipe) courseId: number,
  ) {
    return this.usersService.removeCourse(user.id, courseId);
  }

  // Upload the User's profile pic
  @Post('me/avatar')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: 5 * 1024 * 1024,
      },
    }),
  )
  uploadAvatar(
    @CurrentUser() user: AuthUser<typeof auth>,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.usersService.uploadImage(user.id, 'avatar', file);
  }

  // Upload the User's cover pic
  @Post('me/cover')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: 5 * 1024 * 1024,
      },
    }),
  )
  uploadCover(
    @CurrentUser() user: AuthUser<typeof auth>,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.usersService.uploadImage(user.id, 'cover', file);
  }

  // Search a user
  @Get('search')
  searchUsers(@Query('q') query: string) {
    return this.usersService.searchUsers(query);
  }

  // Get another user's public profile
  @Get(':id')
  getUserProfile(
    @Param('id') id: string,
  ) {
    return this.usersService.getPublicProfile(id);
  }
}

