/**
 * File: lib/comments-api.ts
 *
 * Description:
 * Talks to the backend's comment endpoints and converts what the backend
 * returns into the Comment shape the comment components use.
 */

import type { Comment } from "@/components/posts/comment-item";
import {
    formatRelativeTime,
    isImageFile,
    request,
    toAttachment,
    type ApiPostFile,
    type LikeResult,
} from "@/lib/posts-api";

/** A comment exactly as the backend returns it. */
export interface ApiComment {
    comment_id: string;
    post_id: string;
    parent_id: string | null;
    // null once the comment is deleted
    body: string | null;
    is_anonymous: boolean;
    created_at: string;
    updated_at: string | null;
    edited: boolean;
    deleted: boolean;
    // null when the comment is deleted, or anonymous to this viewer
    author: {
        id: string;
        name: string;
        username: string;
        avatar_url: string | null;
    } | null;
    files: ApiPostFile[];
    likes: number;
    liked_by_me: boolean;
    is_mine: boolean;
    // Only on top-level comments
    replies?: ApiComment[];
}

export interface CreateCommentPayload {
    body: string;
    parent_id?: string;
    files?: File[];
}

export interface UpdateCommentPayload {
    body?: string;
    files?: File[];
    remove_file_ids?: string[];
}

/** Packs a payload as multipart/form-data, the format files are read from. */
function toFormData(payload: CreateCommentPayload | UpdateCommentPayload) {
    const form = new FormData();

    for (const [key, value] of Object.entries(payload)) {
        if (value === undefined) continue;

        if (Array.isArray(value)) {
            // Repeating a field name sends a list
            for (const item of value) {
                form.append(key, item);
            }
        } else {
            form.append(key, String(value));
        }
    }

    return form;
}

/** A post's comments, oldest first, each with its replies. */
export function fetchComments(postId: string): Promise<ApiComment[]> {
    return request<ApiComment[]>(
        `/posts/${encodeURIComponent(postId)}/comments`,
        { cache: "no-store" }
    );
}

/** Adds a comment, or a reply when parent_id is given. */
export function createComment(
    postId: string,
    payload: CreateCommentPayload
): Promise<ApiComment> {
    return request<ApiComment>(`/posts/${encodeURIComponent(postId)}/comments`, {
        method: "POST",
        body: toFormData(payload),
    });
}

export function updateComment(
    commentId: string,
    payload: UpdateCommentPayload
): Promise<ApiComment> {
    return request<ApiComment>(`/comments/${encodeURIComponent(commentId)}`, {
        method: "PATCH",
        body: toFormData(payload),
    });
}

export function deleteComment(commentId: string): Promise<void> {
    return request<void>(`/comments/${encodeURIComponent(commentId)}`, {
        method: "DELETE",
    });
}

/** Likes (like = true) or unlikes a comment. */
export function saveCommentLike(
    commentId: string,
    like: boolean
): Promise<LikeResult> {
    return request<LikeResult>(
        `/comments/${encodeURIComponent(commentId)}/like`,
        { method: like ? "PUT" : "DELETE" }
    );
}

/** Puts stored images back at the end of the comment's HTML. */
export function withImages(body: string, imageUrls: string[]): string {
    const images = imageUrls
        .map((url) => `<img src="${url.replaceAll('"', "&quot;")}" alt="">`)
        .join("");

    return body + images;
}

/**
 * Converts a backend comment into the Comment shape used by the components.
 *
 * course is shown under the author's name (the post's course).
 */
export function toComment(apiComment: ApiComment, course: string): Comment {
    const imageFiles = apiComment.files.filter(isImageFile);
    const body = apiComment.body ?? "";

    return {
        id: apiComment.comment_id,
        authorId: apiComment.author?.id ?? null,
        avatarUrl: apiComment.author?.avatar_url ?? null,
        name: apiComment.deleted
            ? "[deleted]"
            : apiComment.author?.name ?? "Anonymous",
        course,
        body,
        text: withImages(
            body,
            imageFiles.map((file) => file.file_url)
        ),
        images: imageFiles.map((file) => ({
            id: file.file_id,
            url: file.file_url,
        })),
        attachments: apiComment.files
            .filter((file) => !isImageFile(file))
            .map(toAttachment),
        time: formatRelativeTime(apiComment.created_at),
        likes: apiComment.likes,
        likedByMe: apiComment.liked_by_me,
        isMine: apiComment.is_mine,
        edited: apiComment.edited,
        deleted: apiComment.deleted,
        replies: (apiComment.replies ?? []).map((reply) =>
            toComment(reply, course)
        ),
    };
}
