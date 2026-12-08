"use client";

import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useState,
    type ReactNode,
} from "react";

import type { Post } from "@/components/home/post-card";
import {
    fetchSavedNotes,
    removeSavedNote,
    saveNote,
    toPost,
} from "@/lib/posts-api";

interface SavedNotesContextType {
    savedNotes: Post[];
    isSaved: (postId: string | number) => boolean;
    savePost: (postId: string | number) => Promise<void>;
    unsavePost: (postId: string | number) => Promise<void>;
    refreshSavedNotes: () => Promise<void>;
}

const SavedNotesContext = createContext<SavedNotesContextType | undefined>(
    undefined,
);

export function SavedNotesProvider({ children }: { children: ReactNode }) {
    const [savedNotes, setSavedNotes] = useState<Post[]>([]);

    const refreshSavedNotes = useCallback(async () => {
        const response = await fetchSavedNotes();
        setSavedNotes(response.map(toPost));
    }, []);

    useEffect(() => {
        refreshSavedNotes().catch((error) => {
            console.error("Failed to load saved notes:", error);
        });
    }, [refreshSavedNotes]);

    const isSaved = useCallback(
        (postId: string | number) =>
            savedNotes.some((post) => String(post.id) === String(postId)),
        [savedNotes],
    );

    const savePost = useCallback(async (postId: string | number) => {
        await saveNote(String(postId));
        await refreshSavedNotes();
    }, [refreshSavedNotes]);

    const unsavePost = useCallback(async (postId: string | number) => {
        await removeSavedNote(String(postId));
        await refreshSavedNotes();
    }, [refreshSavedNotes]);

    return (
        <SavedNotesContext.Provider
            value={{
                savedNotes,
                isSaved,
                savePost,
                unsavePost,
                refreshSavedNotes,
            }}
        >
            {children}
        </SavedNotesContext.Provider>
    );
}

export function useSavedNotes() {
    const context = useContext(SavedNotesContext);

    if (!context) {
        throw new Error(
            "useSavedNotes must be used within a SavedNotesProvider",
        );
    }

    return context;
}
