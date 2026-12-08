import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { SavedNotesController } from './saved-notes.controller.js';
import { SavedNotesService } from './saved-notes.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [SavedNotesController],
  providers: [SavedNotesService],
})
export class SavedNotesModule {}
