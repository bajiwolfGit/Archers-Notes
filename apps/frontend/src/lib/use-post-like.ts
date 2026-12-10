"use client";

import type { Post } from "@/components/home/post-card";
import { likePost, unlikePost } from "@/lib/posts-api";
import { useLike } from "@/lib/use-like";

const savePostLike = (postId: string, like: boolean) =>
    like ? likePost(postId) : unlikePost(postId);

/** Like state for one post's heart button (see useLike). */
export function usePostLike(post: Post) {
    return useLike(post, savePostLike);
}
