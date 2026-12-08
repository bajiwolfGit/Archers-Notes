import { Controller, Delete, Get, Param, ParseUUIDPipe, Post, } from '@nestjs/common';
import { CurrentUser, type AuthUser, } from '@nestm/better-auth';
import type { auth } from '../auth.js';
import { SavedNotesService } from './saved-notes.service.js';

type LoggedInUser = AuthUser<typeof auth>;

@Controller('saved-notes')
export class SavedNotesController {
  constructor(
    private readonly savedNotesService: SavedNotesService,
  ) {}

  // GET /api/saved-notes
  @Get()
  findAll(@CurrentUser() user: LoggedInUser) {
    return this.savedNotesService.findAll(user.id);
  }

  // POST /api/saved-notes/:postId
  @Post(':postId')
  save(
    @CurrentUser() user: LoggedInUser,
    @Param('postId', ParseUUIDPipe) postId: string,
  ) {
    return this.savedNotesService.save(user.id, postId);
  }

  // DELETE /api/saved-notes/:postId
  @Delete(':postId')
  remove(
    @CurrentUser() user: LoggedInUser,
    @Param('postId', ParseUUIDPipe) postId: string,
  ) {
    return this.savedNotesService.remove(user.id, postId);
  }
}
