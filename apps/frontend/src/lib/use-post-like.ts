"use client";

import { useRef, useState } from "react";

import type { Post } from "@/components/home/post-card";
import { likePost, unlikePost } from "@/lib/posts-api";

/**
 * Like state for one post's heart button.
 *
 * The heart and count change as soon as the button is clicked, then the like
 * is saved. When saving fails, both go back to how they were. Clicks while a
 * save is still running are ignored.
 */
export function usePostLike(post: Post) {
    const [liked, setLiked] = useState(post.likedByMe ?? false);
    const [likes, setLikes] = useState(post.likes);
    const isSaving = useRef(false);

    // When a newer copy of the post arrives (for example after the page
    // reloads its data), start again from its values
    const [shown, setShown] = useState(post);

    if (
        shown.id !== post.id ||
        shown.likes !== post.likes ||
        shown.likedByMe !== post.likedByMe
    ) {
        setShown(post);
        setLiked(post.likedByMe ?? false);
        setLikes(post.likes);
    }

    async function toggleLike() {
        if (isSaving.current) return;
        isSaving.current = true;

        const wasLiked = liked;
        const previousLikes = likes;

        setLiked(!wasLiked);
        setLikes(previousLikes + (wasLiked ? -1 : 1));

        try {
            const postId = String(post.id);
            const result = wasLiked
                ? await unlikePost(postId)
                : await likePost(postId);

            // The backend's count also includes other people's recent likes
            setLiked(result.liked);
            setLikes(result.likes);
        } catch (error) {
            console.error("Failed to update like:", error);
            setLiked(wasLiked);
            setLikes(previousLikes);
        } finally {
            isSaving.current = false;
        }
    }

    return { liked, likes, toggleLike };
}
