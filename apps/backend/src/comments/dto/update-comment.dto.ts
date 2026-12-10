import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { toArray } from '../../posts/dto/update-post.dto.js';
import {
  MAX_COMMENT_LENGTH,
  MAX_FILES_PER_COMMENT,
} from '../comments.constants.js';

// Every field is optional: whatever is left out stays as it is. New files
// are uploaded in the "files" field, as on create.
export class UpdateCommentDto {
  @IsOptional()
  @IsString()
  @MaxLength(MAX_COMMENT_LENGTH)
  body?: string;

  // file_id of each existing file to remove from the comment
  @IsOptional()
  @Transform(toArray)
  @IsArray()
  @ArrayMaxSize(MAX_FILES_PER_COMMENT)
  @IsUUID(undefined, { each: true })
  remove_file_ids?: string[];
}
