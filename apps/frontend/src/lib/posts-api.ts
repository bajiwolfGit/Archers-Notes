/**
 * File: lib/posts-api.ts
 *
 * Description:
 * Talks to the backend's posts and courses endpoints and converts what the
 * backend returns into the Post and Draft shapes the components already use.
 *
 * Usable from both client and server components: nothing here touches the
 * DOM or React.
 */

// Make a random comment

import type { Post } from "@/components/home/post-card";

const isServer = typeof window === "undefined";

export const API_URL = isServer
    ? process.env.BACKEND_INTERNAL_URL
        ? `${process.env.BACKEND_INTERNAL_URL.replace(/\/$/, "")}/api`
        : process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000/api"
    : window.location.hostname === "localhost"
        ? "http://localhost:5000/api"
        : "/api";


/**
 * A file stored in the post_files table. file_url is the file's public URL
 * in the Supabase "post-files" bucket.
 */
export interface ApiPostFile {
    file_id: string;
    file_url: string;
    file_type: string | null;
}

/** A post exactly as the backend returns it. */
export interface ApiPost {
    post_id: string;
    header: string;
    body: string | null;
    status: "draft" | "pending_review" | "published" | "archived";
    created_at: string;
    updated_at: string;
    course: { course_id: number; code: string; name: string };
    author: {
        id: string;
        name: string;
        username: string;
        avatar_url: string | null;
    };
    files: ApiPostFile[];
    likes: number;
    comments: number;
}

/** A verified course, as returned by GET /courses. */
export interface ApiCourse {
    course_id: number;
    code: string;
    name: string;
    college: { college_id: number; name: string };
}

/** Fields of POST /posts. Files are uploaded to the bucket by the backend. */
export interface CreatePostPayload {
    header: string;
    course_id: number;
    body: string;
    status: "draft" | "published";
    files?: File[];
}

/** Fields of PATCH /posts/:id. Anything left out stays as it is. */
export interface UpdatePostPayload {
    header?: string;
    course_id?: number;
    body?: string;
    status?: "draft" | "published";
    // New files to add; the files already on the post are kept
    files?: File[];
    // file_id of each stored file to remove
    remove_file_ids?: string[];
}

/**
 * Packs a create/update payload as multipart/form-data, the format the
 * backend reads uploaded files from. Fields left undefined are not sent.
 */
function toFormData(payload: CreatePostPayload | UpdatePostPayload): FormData {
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

/** Draft shape used by the drafts page and the note editor. */
export interface Draft {
    id: number | string;
    title: string;
    course: string;
    content: string;
    updatedAt: string;
}

/**
 * Sends a request to the backend with the login cookie attached and returns
 * the parsed JSON. Throws an Error carrying the backend's message otherwise.
 */
export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const response = await fetch(`${API_URL}${path}`, {
        ...init,
        credentials: "include",
        headers: {
            // FormData sets its own Content-Type (with the boundary between
            // parts), so it is only set here for JSON text
            ...(typeof init.body === "string"
                ? { "Content-Type": "application/json" }
                : {}),
            ...init.headers,
        },
    });

    if (!response.ok) {
        throw new Error(await readErrorMessage(response));
    }

    // 204 No Content (delete) has no body to parse.
    if (response.status === 204) {
        return undefined as T;
    }

    return (await response.json()) as T;
}

/** Turns a failed response into a message that can be shown to the user. */
async function readErrorMessage(response: Response): Promise<string> {
    if (response.status === 401) {
        return "Please sign in to continue.";
    }

    if (response.status === 413) {
        return "A file is too large. Each image or file must be 5 MB or smaller.";
    }

    try {
        const data: { message?: string | string[] } = await response.json();

        if (Array.isArray(data.message)) {
            return data.message.join(" ");
        }

        if (typeof data.message === "string" && data.message) {
            return data.message;
        }
    } catch {
        // The response had no JSON body; fall through to the generic message.
    }

    return `Something went wrong (${response.status}).`;
}

/** Published posts for the feed, newest first. */
export function fetchPosts(): Promise<ApiPost[]> {
    return request<ApiPost[]>("/posts");
}

/**
 * One post by id. Throws when it does not exist or is not visible to the
 * caller. Never cached, so edits show up on the next visit.
 */
export function fetchPost(postId: string): Promise<ApiPost> {
    return request<ApiPost>(`/posts/${encodeURIComponent(postId)}`, {
        cache: "no-store",
    });
}

/** The logged-in user's own posts, drafts included. */
export function fetchMyPosts(): Promise<ApiPost[]> {
    return request<ApiPost[]>("/posts/mine");
}

/** Published posts belonging to a specific user. */
export function fetchUserPosts(userId: string): Promise<ApiPost[]> {
    return request<ApiPost[]>(
        `/posts/user/${encodeURIComponent(userId)}`
    );
}

/** Courses that may be chosen for a post (verified courses only). */
export function fetchCourses(): Promise<ApiCourse[]> {
    return request<ApiCourse[]>("/courses/verified");
}

export function createPost(payload: CreatePostPayload): Promise<ApiPost> {
    return request<ApiPost>("/posts", {
        method: "POST",
        body: toFormData(payload),
    });
}

export function updatePost(
    postId: string,
    payload: UpdatePostPayload
): Promise<ApiPost> {
    return request<ApiPost>(`/posts/${postId}`, {
        method: "PATCH",
        body: toFormData(payload),
    });
}

export function deletePost(postId: string): Promise<void> {
    return request<void>(`/posts/${postId}`, { method: "DELETE" });
}

/** Whether a stored file is an image (as opposed to a PDF, DOCX, ...). */
export function isImageFile(file: ApiPostFile): boolean {
    return (
        file.file_type?.startsWith("image/") ||
        file.file_url.startsWith("data:image/")
    );
}

/** "Just now", "5 minutes ago", "3 days ago", ... */
export function formatRelativeTime(isoDate: string): string {
    const seconds = Math.floor(
        (Date.now() - new Date(isoDate).getTime()) / 1000
    );

    if (seconds < 60) return "Just now";

    const units: [label: string, seconds: number][] = [
        ["year", 365 * 24 * 60 * 60],
        ["month", 30 * 24 * 60 * 60],
        ["day", 24 * 60 * 60],
        ["hour", 60 * 60],
        ["minute", 60],
    ];

    for (const [label, size] of units) {
        const count = Math.floor(seconds / size);

        if (count >= 1) {
            return `${count} ${label}${count === 1 ? "" : "s"} ago`;
        }
    }

    return "Just now";
}

/** Converts a backend post into the Post shape used by the components. */
export function toPost(apiPost: ApiPost): Post {
    return {
        id: apiPost.post_id,
        authorId: apiPost.author.id,
        name: apiPost.author.name,
        avatar: apiPost.author.avatar_url,
        course: apiPost.course.code,
        time: formatRelativeTime(apiPost.created_at),
        title: apiPost.header,
        content: apiPost.body ?? "",
        images: apiPost.files.filter(isImageFile).map((file) => file.file_url),
        likes: apiPost.likes,
        comments: apiPost.comments,
        createdAt: apiPost.created_at,
    };
}

/**
 * Converts a backend draft into the Draft shape used by the editor.
 *
 * The editor keeps a draft's images inside its HTML, while the backend keeps
 * them in post_files, so the stored images are put back into the content.
 */
export function toDraft(apiPost: ApiPost): Draft {
    const images = apiPost.files
        .filter(isImageFile)
        .map((file) => `<img src="${file.file_url}">`)
        .join("");

    return {
        id: apiPost.post_id,
        title: apiPost.header,
        course: apiPost.course.code,
        content: (apiPost.body ?? "") + images,
        updatedAt: apiPost.updated_at,
    };
}

export function fetchSavedNotes(): Promise<ApiPost[]> {
    return request<ApiPost[]>("/saved-notes");
}

export function saveNote(postId: string): Promise<{ message: string }> {
    return request<{ message: string }>(`/saved-notes/${postId}`, {
        method: "POST",
    });
}

export function removeSavedNote(postId: string): Promise<{ message: string }> {
    return request<{ message: string }>(`/saved-notes/${postId}`, {
        method: "DELETE",
    });
}
