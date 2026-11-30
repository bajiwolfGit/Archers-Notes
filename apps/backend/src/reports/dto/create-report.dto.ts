import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { trimString } from '../../posts/dto/create-post.dto.js';

// Report reasons supported by the frontend.
export const REPORT_REASONS = [
  'Harassment',
  'Threatening Violence',
  'Hate',
  'Minor abuse or sexualization',
  'Sharing personal information',
  'Non-consensual intimate media',
  'Prohibited transaction',
  'Impersonation',
  'Copyright violation',
  'Self-harm or suicide',
  'Spam',
] as const;

export class CreateReportDto {
  // ID of the reported post, when reporting a post.
  @IsOptional()
  @IsUUID()
  post_id?: string;

  // ID of the reported user, when reporting a profile.
  @IsOptional()
  @IsUUID()
  reported_user_id?: string;

  // Multiple report reasons may be selected.
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @ArrayMaxSize(REPORT_REASONS.length)
  @IsIn(REPORT_REASONS, { each: true })
  reasons: string[];

  // Optional explanation provided by the reporter.
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(1000)
  details?: string;
}
