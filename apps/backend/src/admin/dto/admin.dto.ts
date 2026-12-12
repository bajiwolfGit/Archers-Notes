import { Transform, Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ArrayMaxSize,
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

// ---------- Reports ----------

export const REPORT_STATUSES = ['Open', 'In Review', 'Resolved', 'Dismissed'] as const;
export type ReportStatusLabel = (typeof REPORT_STATUSES)[number];

/** Change the status of one or many reports. */
export class UpdateReportsDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  ids: string[];

  @IsIn(REPORT_STATUSES)
  status: ReportStatusLabel;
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
  // Course the new one is based on (its college, and its name by default)
  @Type(() => Number)
  @IsInt()
  targetId: number;

  // The other courses being merged
  @IsArray()
  @ArrayNotEmpty()
  @Type(() => Number)
  @IsInt({ each: true })
  sourceIds: number[];

  // Code of the new course; must not be used by any course yet
  @Transform(trimString)
  @IsString()
  @MinLength(1, { message: 'Enter a code for the new course.' })
  @MaxLength(20)
  code: string;

  // Name of the new course; defaults to the target course's name
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(150)
  name?: string;
}

export class DeleteCourseQueryDto {
  // Course that receives this course's notes and students
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  moveTo?: number;
}
