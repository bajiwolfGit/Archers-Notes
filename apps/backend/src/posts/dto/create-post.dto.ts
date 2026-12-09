import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

// The only statuses a user may choose. The rest (pending_review, archived,
// deleted) are set by the server.
export const USER_STATUSES = ['draft', 'published'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const trimString = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

// The text fields of a new post. The request may be JSON, or
// multipart/form-data when files are attached (the files themselves arrive
// in the "files" field and are checked in post-files.ts).
export class CreatePostDto {
  // Title. May be left empty while the post is a draft.
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(200)
  header?: string;

  // Form fields are always text, so "1" is turned into 1 first
  @Type(() => Number)
  @IsInt()
  @Min(1)
  course_id: number;

  @IsOptional()
  @IsString()
  body?: string | null;

  // "Save Draft" sends draft, "Post Note" sends published. Defaults to draft.
  @IsOptional()
  @IsIn(USER_STATUSES)
  status?: UserStatus;
}
