import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { MAX_COMMENT_LENGTH } from '../comments.constants.js';

// A new comment or reply. The request may be JSON, or multipart/form-data
// when files are attached (the files arrive in the "files" field).
export class CreateCommentDto {
  // HTML from the comment editor. May be empty when files are attached.
  @IsOptional()
  @IsString()
  @MaxLength(MAX_COMMENT_LENGTH)
  body?: string;

  // The comment being replied to, if this is a reply
  @IsOptional()
  @IsUUID()
  parent_id?: string;
}
