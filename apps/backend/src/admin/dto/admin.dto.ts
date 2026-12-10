import { Transform, Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { trimString } from '../../posts/dto/create-post.dto.js';

// ---------- Notes ----------

export const NOTE_STATUSES = ['Live', 'Hidden', 'Removed'] as const;
export type NoteStatusLabel = (typeof NOTE_STATUSES)[number];

export class SetNoteStatusDto {
  @IsIn(NOTE_STATUSES)
  status: NoteStatusLabel;

  // Dismiss the note's open reports (approve) or resolve them (hide/remove)
  @IsOptional()
  @IsBoolean()
  closeReports?: boolean;
}

// ---------- Courses ----------

export class SaveCourseDto {
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(20)
  code: string;

  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(150)
  name: string;

  // College name as shown in the UI, e.g. "CCS"
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  college: string;
}

export class SetCourseStatusDto {
  @IsIn(['Verified', 'Pending'])
  status: 'Verified' | 'Pending';
}

export class MergeCoursesDto {
  @Type(() => Number)
  @IsInt()
  targetId: number;

  @IsArray()
  @ArrayNotEmpty()
  @Type(() => Number)
  @IsInt({ each: true })
  sourceIds: number[];
}

export class DeleteCourseQueryDto {
  // Course that receives this course's notes and students
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  moveTo?: number;
}
