import {
  bucketFilePathFromUrl,
  postFilePathFromUrl,
} from './supabase-storage.service.js';

const ORIGIN = 'https://demo.supabase.co';
const BUCKET_URL = `${ORIGIN}/storage/v1/object/public/post-files/`;

describe('postFilePathFromUrl', () => {
  it('finds the path of a file in the post-files bucket', () => {
    expect(postFilePathFromUrl(`${BUCKET_URL}user/post/a.png`, ORIGIN)).toBe(
      'user/post/a.png',
    );
  });

  it('decodes characters escaped in the URL', () => {
    expect(postFilePathFromUrl(`${BUCKET_URL}user/my%20notes.pdf`, ORIGIN)).toBe(
      'user/my notes.pdf',
    );
  });

  it('ignores URLs that are not in the bucket', () => {
    for (const url of [
      'data:image/png;base64,iVBORw0KGgo=',
      `${ORIGIN}/storage/v1/object/public/profile-images/user/avatar/a.png`,
      'https://other.supabase.co/storage/v1/object/public/post-files/a.png',
      BUCKET_URL,
    ]) {
      expect(postFilePathFromUrl(url, ORIGIN)).toBeNull();
    }
  });
});

describe('bucketFilePathFromUrl', () => {
  const COMMENT_BUCKET_URL = `${ORIGIN}/storage/v1/object/public/comment-files/`;

  it('finds the path of a file in the comment-files bucket', () => {
    expect(
      bucketFilePathFromUrl(
        `${COMMENT_BUCKET_URL}user/comment/r/my%20notes.pdf`,
        ORIGIN,
        'comment-files',
      ),
    ).toBe('user/comment/r/my notes.pdf');
  });

  it('does not mix up the two buckets', () => {
    expect(
      bucketFilePathFromUrl(`${BUCKET_URL}user/post/a.png`, ORIGIN, 'comment-files'),
    ).toBeNull();
    expect(
      bucketFilePathFromUrl(`${COMMENT_BUCKET_URL}user/c/a.png`, ORIGIN, 'post-files'),
    ).toBeNull();
  });
});
