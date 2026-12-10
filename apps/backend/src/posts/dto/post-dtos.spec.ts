import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreatePostDto } from './create-post.dto.js';
import { UpdatePostDto } from './update-post.dto.js';

// Mirrors the global ValidationPipe({ whitelist: true, transform: true })
async function check<T extends object>(
  dto: new () => T,
  payload: Record<string, unknown>,
) {
  const instance = plainToInstance(dto, payload);
  const errors = await validate(instance, { whitelist: true });
  return { instance, invalid: errors.map((error) => error.property) };
}

const FILE_ID = '33333333-3333-4333-8333-333333333333';

describe('CreatePostDto', () => {
  it('accepts a full post and trims the title', async () => {
    const { instance, invalid } = await check(CreatePostDto, {
      header: '  Midterms Reviewer  ',
      course_id: 1,
      body: '<p>Notes</p>',
      status: 'published',
    });

    expect(invalid).toEqual([]);
    expect(instance.header).toBe('Midterms Reviewer');
  });

  it('accepts a draft with nothing but a course', async () => {
    const { invalid } = await check(CreatePostDto, { course_id: 1 });

    expect(invalid).toEqual([]);
  });

  it('reads course_id sent as form text', async () => {
    const { instance, invalid } = await check(CreatePostDto, {
      course_id: '7',
    });

    expect(invalid).toEqual([]);
    expect(instance.course_id).toBe(7);
  });

  it('requires a whole-number course_id', async () => {
    for (const course_id of [undefined, 'abc', '1.5', 0]) {
      const { invalid } = await check(CreatePostDto, { course_id });
      expect(invalid).toEqual(['course_id']);
    }
  });

  it('rejects a title longer than the column allows', async () => {
    const { invalid } = await check(CreatePostDto, {
      course_id: 1,
      header: 'a'.repeat(201),
    });

    expect(invalid).toEqual(['header']);
  });

  it('only lets the user choose draft or published', async () => {
    for (const status of ['deleted', 'archived', 'pending_review']) {
      const { invalid } = await check(CreatePostDto, { course_id: 1, status });
      expect(invalid).toEqual(['status']);
    }
  });

  it('drops a "files" text field: files only come in as real uploads', async () => {
    const { instance, invalid } = await check(CreatePostDto, {
      course_id: 1,
      files: [{ file_url: 'data:image/png;base64,iVBORw0KGgo=' }],
    });

    expect(invalid).toEqual([]);
    expect(instance).not.toHaveProperty('files');
  });
});

describe('UpdatePostDto', () => {
  it('accepts an empty change and a partial change', async () => {
    expect((await check(UpdatePostDto, {})).invalid).toEqual([]);
    expect(
      (await check(UpdatePostDto, { body: null, status: 'draft' })).invalid,
    ).toEqual([]);
  });

  it('reads course_id sent as form text', async () => {
    const { instance, invalid } = await check(UpdatePostDto, {
      course_id: '2',
    });

    expect(invalid).toEqual([]);
    expect(instance.course_id).toBe(2);
  });

  it('requires file ids to remove to be UUIDs', async () => {
    const ok = await check(UpdatePostDto, { remove_file_ids: [FILE_ID] });
    expect(ok.invalid).toEqual([]);

    const bad = await check(UpdatePostDto, { remove_file_ids: ['f1'] });
    expect(bad.invalid).toEqual(['remove_file_ids']);
  });

  it('accepts a single file id sent as one form field', async () => {
    const { instance, invalid } = await check(UpdatePostDto, {
      remove_file_ids: FILE_ID,
    });

    expect(invalid).toEqual([]);
    expect(instance.remove_file_ids).toEqual([FILE_ID]);
  });

  it('drops fields the client is not allowed to set', async () => {
    const { instance, invalid } = await check(UpdatePostDto, {
      header: 'Title',
      user_id: '22222222-2222-4222-8222-222222222222',
    });

    expect(invalid).toEqual([]);
    expect(instance).not.toHaveProperty('user_id');
  });
});
