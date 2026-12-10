import { BadRequestException } from '@nestjs/common';
import { MAX_FILE_BYTES } from './posts.constants.js';

// A file as the upload middleware (multer) hands it over. Only the fields
// used here are listed.
export interface UploadedPostFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

// An uploaded file that passed every check and is ready to be stored
export interface CheckedPostFile {
  data: Buffer;
  contentType: string;
  extension: string;
  fileType: string;
  // Safe version of the original file name, ending in the file's real
  // extension. It is kept in the bucket path so downloads get a readable name.
  fileName: string;
}

const MAX_NAME_LENGTH = 100;

// Turns the uploaded file's name into one that is safe to use in a bucket
// path: letters, digits, spaces, dots, dashes, underscores and brackets only,
// at most 100 characters, ending in the given extension.
export function safeFileName(originalName: string, extension: string): string {
  // multer reads file names as Latin-1, so UTF-8 names (accents, emoji, ...)
  // arrive garbled. Read them back as UTF-8 when that is what they were.
  const utf8 = Buffer.from(originalName, 'latin1').toString('utf8');
  const name = utf8.includes('�') ? originalName : utf8;

  const base = name
    .replace(/\.[^.]*$/, '') // drop the given extension; the real one is added
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '') // "é" becomes "e"
    .replace(/[^A-Za-z0-9 ._()-]+/g, '_')
    .replace(/\s+/g, ' ')
    .replace(/_+/g, '_')
    .replace(/^[\s._-]+|[\s._-]+$/g, '')
    .slice(0, MAX_NAME_LENGTH)
    .trim();

  return `${base || 'file'}.${extension}`;
}

interface AllowedType {
  // Extension given to the stored file
  extension: string;
  // Value saved in post_files.file_type (VARCHAR(50))
  fileType: string;
  // Checks the file's first bytes, so a file cannot pass just by being
  // labelled with an allowed type
  looksValid: (data: Buffer) => boolean;
}

const startsWith =
  (bytes: number[], offset = 0) =>
  (data: Buffer) =>
    data.length >= offset + bytes.length &&
    bytes.every((byte, index) => data[offset + index] === byte);

const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));

// DOCX, PPTX and XLSX files are ZIP archives
const isZip = startsWith([0x50, 0x4b, 0x03, 0x04]);

// Same list as the bucket's "Allowed MIME types" setting
const ALLOWED_TYPES: Record<string, AllowedType> = {
  'image/jpeg': {
    extension: 'jpg',
    fileType: 'image/jpeg',
    looksValid: startsWith([0xff, 0xd8, 0xff]),
  },
  'image/png': {
    extension: 'png',
    fileType: 'image/png',
    looksValid: startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  },
  'image/webp': {
    extension: 'webp',
    fileType: 'image/webp',
    looksValid: (data) =>
      startsWith(ascii('RIFF'))(data) && startsWith(ascii('WEBP'), 8)(data),
  },
  'image/gif': {
    extension: 'gif',
    fileType: 'image/gif',
    looksValid: startsWith(ascii('GIF8')),
  },
  'application/pdf': {
    extension: 'pdf',
    fileType: 'application/pdf',
    looksValid: startsWith(ascii('%PDF-')),
  },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': {
    extension: 'docx',
    fileType: 'docx',
    looksValid: isZip,
  },
  'application/vnd.openxmlformats-officedocument.presentationml.presentation':
    {
      extension: 'pptx',
      fileType: 'pptx',
      looksValid: isZip,
    },
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
    extension: 'xlsx',
    fileType: 'xlsx',
    looksValid: isZip,
  },
};

const ALLOWED_LIST = 'JPEG, PNG, WebP, GIF, PDF, DOCX, PPTX or XLSX';

// Checks every uploaded file before anything is stored. Throws a 400 that
// names the first file that fails.
export function checkPostFiles(files: UploadedPostFile[]): CheckedPostFile[] {
  return files.map((file) => {
    const name = file.originalname || 'A file';
    const type = ALLOWED_TYPES[file.mimetype];

    if (!type) {
      throw new BadRequestException(
        `${name} is not an allowed file type. Use ${ALLOWED_LIST}.`,
      );
    }
    if (file.size === 0) {
      throw new BadRequestException(`${name} is empty.`);
    }
    if (file.size > MAX_FILE_BYTES) {
      throw new BadRequestException(`${name} is larger than 5 MB.`);
    }
    if (!type.looksValid(file.buffer)) {
      throw new BadRequestException(
        `${name} does not look like a real ${type.extension.toUpperCase()} file.`,
      );
    }

    return {
      data: file.buffer,
      contentType: file.mimetype,
      extension: type.extension,
      fileType: type.fileType,
      fileName: safeFileName(file.originalname, type.extension),
    };
  });
}
