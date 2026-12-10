"use client";

import { useRef, useState } from "react";

import type { LikeResult } from "@/lib/posts-api";

/** Anything with a heart button: a post or a comment. */
export interface Likeable {
    id: string | number;
    likes: number;
    likedByMe?: boolean;
}

/**
 * Like state for one heart button.
 *
 * The heart and count change as soon as the button is clicked, then the like
 * is saved with save(id, like). When saving fails, both go back to how they
 * were. Clicks while a save is still running are ignored.
 */
export function useLike(
    item: Likeable,
    save: (id: string, like: boolean) => Promise<LikeResult>
) {
    const [liked, setLiked] = useState(item.likedByMe ?? false);
    const [likes, setLikes] = useState(item.likes);
    const isSaving = useRef(false);

    // When a new copy of the item arrives (e.g. after the list is reloaded),
    // show its values instead
    const [shown, setShown] = useState(item);

    if (
        shown.id !== item.id ||
        shown.likes !== item.likes ||
        shown.likedByMe !== item.likedByMe
    ) {
        setShown(item);
        setLiked(item.likedByMe ?? false);
        setLikes(item.likes);
    }

    async function toggleLike() {
        if (isSaving.current) return;
        isSaving.current = true;

        const wasLiked = liked;
        const previousLikes = likes;

        setLiked(!wasLiked);
        setLikes(previousLikes + (wasLiked ? -1 : 1));

        try {
            const result = await save(String(item.id), !wasLiked);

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
