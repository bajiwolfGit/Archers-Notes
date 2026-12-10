import type { Prisma } from '../generated/prisma/client.js';

// Fields read for every comment. viewerId (the logged-in user, if any) is
// used for liked_by_me.
export function commentSelectFor(viewerId?: string) {
  return {
    comment_id: true,
    post_id: true,
    parent_id: true,
    user_id: true,
    body: true,
    is_anonymous: true,
    created_at: true,
    updated_at: true,
    deleted_at: true,
    users: { select: { id: true, name: true, username: true, avatar_url: true } },
    comment_files: { select: { file_id: true, file_url: true, file_type: true } },
    // The viewer's own like, if any. An empty "in" list matches no one, so a
    // logged-out viewer never has a like.
    comment_votes: {
      where: {
        user_id: viewerId ? { equals: viewerId } : { in: [] },
        value: { gt: 0 },
      },
      select: { value: true },
    },
    _count: {
      select: { comment_votes: { where: { value: { gt: 0 } } } },
    },
  } satisfies Prisma.commentsSelect;
}

export type CommentRow = Prisma.commentsGetPayload<{
  select: ReturnType<typeof commentSelectFor>;
}>;

// Who is looking at the comments
export interface CommentViewer {
  id?: string;
  isAdmin: boolean;
}

// One comment as the API returns it. A deleted comment keeps its place (so
// its replies still make sense) but loses its text, files and author.
// An anonymous comment hides its author from everyone except the author
// and admins.
export function toCommentResponse(row: CommentRow, viewer: CommentViewer) {
  const deleted = row.deleted_at !== null;
  const isMine = viewer.id !== undefined && row.user_id === viewer.id;
  const showAuthor =
    !deleted && (!row.is_anonymous || isMine || viewer.isAdmin);

  return {
    comment_id: row.comment_id,
    post_id: row.post_id,
    parent_id: row.parent_id,
    body: deleted ? null : row.body,
    is_anonymous: row.is_anonymous,
    created_at: row.created_at,
    updated_at: row.updated_at,
    edited: !deleted && row.updated_at !== null,
    deleted,
    author: showAuthor ? row.users : null,
    files: deleted ? [] : row.comment_files,
    likes: row._count.comment_votes,
    liked_by_me: row.comment_votes.length > 0,
    is_mine: !deleted && isMine,
  };
}

export type CommentResponse = ReturnType<typeof toCommentResponse>;

export type CommentThread = CommentResponse & { replies: CommentResponse[] };

// Arranges a post's comments (oldest first) into top-level comments, each
// with its replies.
//
// - Deleted replies are left out.
// - A deleted top-level comment stays, as a placeholder, only while it has
//   replies to show.
// - Replies are one level deep. A reply whose parent is itself a reply
//   (which the API never creates) is shown under the top-level comment.
export function toCommentThreads(
  rows: CommentRow[],
  viewer: CommentViewer,
): CommentThread[] {
  const byId = new Map(rows.map((row) => [row.comment_id, row]));

  const topLevelOf = (row: CommentRow): string => {
    let current = row;
    const seen = new Set<string>();
    while (current.parent_id && byId.has(current.parent_id)) {
      if (seen.has(current.comment_id)) break;
      seen.add(current.comment_id);
      current = byId.get(current.parent_id)!;
    }
    return current.comment_id;
  };

  const threads = new Map<string, CommentThread>();

  for (const row of rows) {
    if (row.parent_id === null) {
      threads.set(row.comment_id, {
        ...toCommentResponse(row, viewer),
        replies: [],
      });
    }
  }

  for (const row of rows) {
    if (row.parent_id === null || row.deleted_at !== null) continue;
    threads.get(topLevelOf(row))?.replies.push(toCommentResponse(row, viewer));
  }

  return [...threads.values()].filter(
    (thread) => !thread.deleted || thread.replies.length > 0,
  );
}
