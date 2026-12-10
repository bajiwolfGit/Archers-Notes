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
import type { UploadedPostFile } from '../posts/post-files.js';
import {
  FILES_FIELD,
  MAX_FILE_BYTES,
  MAX_TEXT_FIELD_BYTES,
} from '../posts/posts.constants.js';
import { MAX_FILES_PER_COMMENT } from './comments.constants.js';
import { CommentsService } from './comments.service.js';
import { CreateCommentDto } from './dto/create-comment.dto.js';
import { UpdateCommentDto } from './dto/update-comment.dto.js';

type LoggedInUser = AuthUser<typeof auth>;

// Reads multipart/form-data requests: up to 5 files in the "files" field, kept
// in memory until they are sent to Supabase Storage. A file over 5 MB is
// answered with 413. JSON requests (no files) pass through untouched.
const FileUploads = FilesInterceptor(FILES_FIELD, MAX_FILES_PER_COMMENT, {
  limits: { fileSize: MAX_FILE_BYTES, fieldSize: MAX_TEXT_FIELD_BYTES },
});

// Routes are login-only unless marked otherwise: BetterAuthModule registers a
// global guard that rejects requests without a session.
@Controller()
export class CommentsController {
  constructor(private readonly commentsService: CommentsService) {}

  // A post's comments, oldest first, each with its replies. Open to
  // everyone; when logged in, liked_by_me and is_mine are filled in.
  @Get('posts/:postId/comments')
  @OptionalAuth()
  findForPost(
    @Param('postId', ParseUUIDPipe) postId: string,
    @CurrentUser() user: LoggedInUser | null,
  ) {
    return this.commentsService.findForPost(postId, user?.id);
  }

  // Comment on a post, or reply to a comment by sending parent_id. Files, if
  // any, are uploaded in the "files" field of a multipart/form-data request.
  @Post('posts/:postId/comments')
  @UseInterceptors(FileUploads)
  create(
    @Param('postId', ParseUUIDPipe) postId: string,
    @CurrentUser() user: LoggedInUser,
    @Body() dto: CreateCommentDto,
    @UploadedFiles() files?: UploadedPostFile[],
  ) {
    return this.commentsService.create(postId, user.id, dto, files);
  }

  // Edit a comment's text, add files, or remove them (remove_file_ids).
  // Author only.
  @Patch('comments/:id')
  @UseInterceptors(FileUploads)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: LoggedInUser,
    @Body() dto: UpdateCommentDto,
    @UploadedFiles() files?: UploadedPostFile[],
  ) {
    return this.commentsService.update(id, user.id, dto, files);
  }

  // Delete a comment. Its author or an admin.
  @Delete('comments/:id')
  @HttpCode(204)
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: LoggedInUser,
  ) {
    return this.commentsService.remove(id, user.id);
  }

  // Like a comment. Liking it twice changes nothing. Answers { likes, liked }.
  @Put('comments/:id/like')
  like(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: LoggedInUser,
  ) {
    return this.commentsService.like(id, user.id);
  }

  // Remove your like from a comment. Answers { likes, liked: false }.
  @Delete('comments/:id/like')
  unlike(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: LoggedInUser,
  ) {
    return this.commentsService.unlike(id, user.id);
  }
}
