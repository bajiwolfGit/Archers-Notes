import { BadRequestException } from '@nestjs/common';
import { checkPostFiles, type UploadedPostFile } from './post-files.js';
import { MAX_FILE_BYTES } from './posts.constants.js';

function upload(
  mimetype: string,
  content: number[] | string,
  originalname = 'notes',
): UploadedPostFile {
  const buffer = Buffer.from(content as never);
  return { originalname, mimetype, size: buffer.length, buffer };
}

const PNG_BYTES = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0];
const ZIP_BYTES = [0x50, 0x4b, 0x03, 0x04, 0];

describe('checkPostFiles', () => {
  it('accepts every allowed type and labels it for post_files', () => {
    const checked = checkPostFiles([
      upload('image/jpeg', [0xff, 0xd8, 0xff, 0xe0]),
      upload('image/png', PNG_BYTES),
      upload('image/webp', 'RIFF\0\0\0\0WEBPVP8 '),
      upload('image/gif', 'GIF89a'),
      upload('application/pdf', '%PDF-1.7'),
      upload(
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        ZIP_BYTES,
      ),
      upload(
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        ZIP_BYTES,
      ),
      upload(
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ZIP_BYTES,
      ),
    ]);

    expect(checked.map((file) => [file.extension, file.fileType])).toEqual([
      ['jpg', 'image/jpeg'],
      ['png', 'image/png'],
      ['webp', 'image/webp'],
      ['gif', 'image/gif'],
      ['pdf', 'application/pdf'],
      ['docx', 'docx'],
      ['pptx', 'pptx'],
      ['xlsx', 'xlsx'],
    ]);
  });

  it('accepts no files at all', () => {
    expect(checkPostFiles([])).toEqual([]);
  });

  it('rejects types that are not on the list, SVG included', () => {
    for (const mimetype of ['image/svg+xml', 'text/html', 'application/zip']) {
      expect(() =>
        checkPostFiles([upload(mimetype, '<svg/>', 'bad-file')]),
      ).toThrow('bad-file is not an allowed file type');
    }
  });

  it('rejects a file whose contents do not match its type', () => {
    expect(() =>
      checkPostFiles([upload('image/png', '<script>alert(1)</script>', 'x.png')]),
    ).toThrow('x.png does not look like a real PNG file');

    expect(() =>
      checkPostFiles([upload('application/pdf', PNG_BYTES, 'y.pdf')]),
    ).toThrow(BadRequestException);
  });

  it('rejects empty files and files over 5 MB', () => {
    expect(() => checkPostFiles([upload('image/png', [], 'empty.png')])).toThrow(
      'empty.png is empty.',
    );

    const big = upload('image/png', PNG_BYTES, 'big.png');
    big.size = MAX_FILE_BYTES + 1;
    expect(() => checkPostFiles([big])).toThrow('big.png is larger than 5 MB.');
  });
});
