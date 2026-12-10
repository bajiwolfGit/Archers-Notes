import { Injectable, BadRequestException, InternalServerErrorException } from '@nestjs/common';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import type { Multer } from 'multer';

export type ImageType = 'avatar' | 'cover';

// Bucket that holds the files attached to posts (notes)
export const POST_FILES_BUCKET = 'post-files';

// Where a file in the post-files bucket lives, given its public URL.
// Returns null for any other URL, such as an older file that was saved
// in the database as a base64 data URL.
export function postFilePathFromUrl(
  url: string,
  supabaseOrigin: string,
): string | null {
  const prefix = `${supabaseOrigin}/storage/v1/object/public/${POST_FILES_BUCKET}/`;

  if (!url.startsWith(prefix)) return null;

  const path = decodeURIComponent(url.slice(prefix.length));
  return path === '' ? null : path;
}

@Injectable()
export class SupabaseStorageService {
  private readonly supabase: SupabaseClient;

  // e.g. https://<project>.supabase.co
  private readonly supabaseOrigin: string;

  private readonly bucketName = 'profile-images';
  private readonly maxFileSize = 5 * 1024 * 1024;

  private readonly allowedTypes: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
  };

  constructor() {
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY;

    if (!supabaseUrl || !supabaseSecretKey) {
      throw new Error('Supabase environment variables are missing.');
    }

    // Only the project's base URL is used, so a URL copied with a path
    // (such as ".../rest/v1/") still reaches Storage.
    this.supabaseOrigin = new URL(supabaseUrl).origin;

    this.supabase = createClient(
      this.supabaseOrigin,
      supabaseSecretKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      },
    );
  }

  async uploadImage(
    userId: string,
    type: ImageType,
    file: Express.Multer.File,
  ) {
    if (!file) {
      throw new BadRequestException('No image was provided.');
    }

    if (file.size > this.maxFileSize) {
      throw new BadRequestException('Image must not exceed 5 MB.');
    }

    const extension = this.allowedTypes[file.mimetype];

    if (!extension) {
      throw new BadRequestException('Only JPEG, PNG, and WebP images are allowed.');
    }

    // Generate a unique path for every upload.
    const filePath = `${userId}/${type}/${randomUUID()}.${extension}`;

    const { error } = await this.supabase.storage
      .from(this.bucketName)
      .upload(filePath, file.buffer, {
        contentType: file.mimetype,
        cacheControl: '3600',
        upsert: false,
      });

    if (error) {
      console.error('Supabase upload error:', error);
      throw new InternalServerErrorException('Image upload failed.');
    }

    const { data } = this.supabase.storage
      .from(this.bucketName)
      .getPublicUrl(filePath);

    return {
      url: data.publicUrl,
      path: filePath,
    };
  }

  // Uploads one file attached to a post and returns its public URL.
  // The file's type and size are checked by the posts module beforehand.
  async uploadPostFile(
    filePath: string,
    data: Buffer,
    contentType: string,
  ): Promise<string> {
    const { error } = await this.supabase.storage
      .from(POST_FILES_BUCKET)
      .upload(filePath, data, {
        contentType,
        cacheControl: '3600',
        upsert: false,
      });

    if (error) {
      console.error('Supabase upload error:', error);
      throw new InternalServerErrorException('File upload failed.');
    }

    return this.supabase.storage.from(POST_FILES_BUCKET).getPublicUrl(filePath)
      .data.publicUrl;
  }

  // Deletes post files by their public URLs. URLs outside the bucket are
  // skipped. A failure is logged rather than thrown: by the time this runs
  // the database is already correct, and a leftover file only takes space.
  async removePostFiles(urls: string[]): Promise<void> {
    const paths = urls
      .map((url) => postFilePathFromUrl(url, this.supabaseOrigin))
      .filter((path): path is string => path !== null);

    if (paths.length === 0) return;

    const { error } = await this.supabase.storage
      .from(POST_FILES_BUCKET)
      .remove(paths);

    if (error) {
      console.error('Supabase delete error:', error);
    }
  }
}
