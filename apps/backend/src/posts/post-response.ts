import { Prisma } from '../generated/prisma/client.js';

// Everything the API returns about a post, for the user with the given id
// (or for nobody, when no one is logged in). Shared by the posts and saved
// notes endpoints so a post looks the same everywhere.
export function postSelectFor(userId?: string) {
  return {
    post_id: true,
    header: true,
    body: true,
    status: true,
    created_at: true,
    updated_at: true,
    courses: { select: { course_id: true, code: true, name: true } },
    users: {
      select: { id: true, name: true, username: true, avatar_url: true },
    },
    post_files: { select: { file_id: true, file_url: true, file_type: true } },
    // The caller's own like, if any. When nobody is logged in this matches
    // no rows (user_id IN ()), so liked_by_me comes out false.
    post_votes: {
      where: {
        user_id: userId ? { equals: userId } : { in: [] },
        value: { gt: 0 },
      },
      select: { value: true },
    },
    _count: {
      select: {
        // Deleted comments are not counted
        comments: { where: { deleted_at: null } },
        post_votes: { where: { value: { gt: 0 } } },
      },
    },
  } satisfies Prisma.postsSelect;
}

export type PostRow = Prisma.postsGetPayload<{
  select: ReturnType<typeof postSelectFor>;
}>;

// Renames the Prisma relation fields to what they mean for a post
export function toPostResponse(row: PostRow) {
  const { courses, users, post_files, post_votes, _count, ...post } = row;

  return {
    ...post,
    course: courses,
    author: users,
    files: post_files,
    likes: _count.post_votes,
    liked_by_me: post_votes.length > 0,
    comments: _count.comments,
  };
}

export type PostResponse = ReturnType<typeof toPostResponse>;
