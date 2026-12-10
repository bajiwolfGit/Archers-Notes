import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';
import { MAX_FILES_PER_POST } from '../posts.constants.js';
import {
  trimString,
  USER_STATUSES,
  type UserStatus,
} from './create-post.dto.js';

// A form field sent once arrives as a single string, and as an array only
// when it is repeated, so a single value is wrapped in an array.
export const toArray = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? [value] : value;

// Every field is optional: whatever is left out stays as it is. New files
// are uploaded in the "files" field, as on create.
export class UpdatePostDto {
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(200)
  header?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  course_id?: number;

  @IsOptional()
  @IsString()
  body?: string | null;

  // draft -> published publishes a draft; published -> draft unpublishes.
  @IsOptional()
  @IsIn(USER_STATUSES)
  status?: UserStatus;

  // file_id of each existing file to remove from the post.
  @IsOptional()
  @Transform(toArray)
  @IsArray()
  @ArrayMaxSize(MAX_FILES_PER_POST)
  @IsUUID(undefined, { each: true })
  remove_file_ids?: string[];
}
