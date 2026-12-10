import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import {
  CurrentUser,
  OptionalAuth,
  type AuthUser,
} from '@nestm/better-auth';
import type { auth } from '../auth.js';
import { CreatePostDto } from './dto/create-post.dto.js';
import {
  ListMyPostsQueryDto,
  ListPostsQueryDto,
} from './dto/list-posts-query.dto.js';
import { UpdatePostDto } from './dto/update-post.dto.js';
import type { UploadedPostFile } from './post-files.js';
import {
  FILES_FIELD,
  MAX_FILE_BYTES,
  MAX_FILES_PER_POST,
  MAX_TEXT_FIELD_BYTES,
} from './posts.constants.js';
import { PostsService } from './posts.service.js';

type LoggedInUser = AuthUser<typeof auth>;

// Reads multipart/form-data requests: up to 10 files in the "files" field,
// kept in memory until they are sent to Supabase Storage. A file over 5 MB
// is answered with 413. JSON requests (no files) pass through untouched.
const FileUploads = FilesInterceptor(FILES_FIELD, MAX_FILES_PER_POST, {
  limits: { fileSize: MAX_FILE_BYTES, fieldSize: MAX_TEXT_FIELD_BYTES },
});

// Routes are login-only unless marked otherwise: BetterAuthModule registers a
// global guard that rejects requests without a session.
@Controller('posts')
export class PostsController {
  constructor(private readonly postsService: PostsService) {}

  // Feed of published posts. Optional filter: GET /posts?course=STSWENG
  // Open to everyone; when logged in, liked_by_me shows the user's likes.
  @Get()
  @OptionalAuth()
  findAll(
    @Query() query: ListPostsQueryDto,
    @CurrentUser() user: LoggedInUser | null,
  ) {
    return this.postsService.findAll(query, user?.id);
  }

  // The logged-in user's own posts. GET /posts/mine?status=draft lists drafts.
  // Declared before ':id' so "mine" is not read as a post id.
  @Get('mine')
  findMine(
    @CurrentUser() user: LoggedInUser,
    @Query() query: ListMyPostsQueryDto,
  ) {
    return this.postsService.findMine(user.id, query);
  }

  // Published posts belonging to a specific user. Open to everyone; when
  // logged in, liked_by_me shows the user's likes.
  @Get('user/:userId')
  @OptionalAuth()
  findUserPosts(
    @Param('userId', ParseUUIDPipe) userId: string,
    @CurrentUser() user: LoggedInUser | null,
  ) {
    return this.postsService.findUserPosts(userId, user?.id);
  }

  // One post. Published posts are public; a draft only opens for its author.
  @Get(':id')
  @OptionalAuth()
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: LoggedInUser | null,
  ) {
    return this.postsService.findOne(id, user?.id);
  }

  // Create a post or save a draft, depending on "status". Files, if any, are
  // uploaded in the "files" field of a multipart/form-data request.
  @Post()
  @UseInterceptors(FileUploads)
  create(
    @CurrentUser() user: LoggedInUser,
    @Body() dto: CreatePostDto,
    @UploadedFiles() files?: UploadedPostFile[],
  ) {
    return this.postsService.create(user.id, dto, files);
  }

  // Edit a post, publish a draft, or add/remove files. Author only.
  // New files go in the "files" field, like on create.
  @Patch(':id')
  @UseInterceptors(FileUploads)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: LoggedInUser,
    @Body() dto: UpdatePostDto,
    @UploadedFiles() files?: UploadedPostFile[],
  ) {
    return this.postsService.update(id, user.id, dto, files);
  }

  // Like a published post. Liking it twice changes nothing.
  // Answers { likes, liked: true }.
  @Put(':id/like')
  like(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: LoggedInUser,
  ) {
    return this.postsService.like(id, user.id);
  }

  // Remove your like from a post. Answers { likes, liked: false }.
  @Delete(':id/like')
  unlike(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: LoggedInUser,
  ) {
    return this.postsService.unlike(id, user.id);
  }

  // Delete a post or draft. Author only.
  @Delete(':id')
  @HttpCode(204)
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: LoggedInUser,
  ) {
    return this.postsService.remove(id, user.id);
  }
}
