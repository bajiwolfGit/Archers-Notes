/**
 * File: components/admin/admin-note-view.tsx
 *
 * Description:
 * Loads one note in any status (hidden and removed included) and shows it
 * next to its moderation panel.
 */

"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

import PostDetails from "@/components/posts/post-details";
import AdminNoteModeration from "@/components/admin/admin-note-moderation";

import { fetchAdminNote, type AdminNoteDetails } from "@/lib/admin-api";
import { toPost } from "@/lib/posts-api";

export default function AdminNoteView({ noteId }: { noteId: string }) {
    const [details, setDetails] = useState<AdminNoteDetails | null>(null);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(() => {
        fetchAdminNote(noteId)
            .then(setDetails)
            .catch((err: unknown) =>
                setError(err instanceof Error ? err.message : "Note not found.")
            );
    }, [noteId]);

    useEffect(() => {
        load();
    }, [load]);

    if (error) {
        return (
            <div className="mx-auto w-full max-w-[480px] px-6 py-20 text-center">
                <h1 className="text-lg font-semibold text-[#303a36]">Note not found</h1>
                <p className="mt-2 text-sm text-gray-500">{error}</p>
                <Link
                    href="/admin/notes"
                    className="mt-6 inline-block rounded-full border border-[#00A651] px-6 py-2 text-sm text-[#00A651] hover:bg-green-50"
                >
                    Back to Notes
                </Link>
            </div>
        );
    }

    if (!details) return null;

    const post = toPost(details.post);

    const moderation = (
        <AdminNoteModeration
            post={post}
            status={details.moderationStatus}
            reports={details.reports}
            onChanged={setDetails}
            onEdited={load}
        />
    );

    return (
        <div className="relative w-full px-6 py-7">

            {/* Small screens: moderation panel above the note */}
            <div className="mb-5 xl:hidden">{moderation}</div>

            {/*
             * Admin Note Details:
             * Matches the user-side post details layout.
             */}
            <div className="relative left-1/2 w-full max-w-120 -translate-x-[calc(50%+111px)]">
                <PostDetails post={post} mode="admin" />
            </div>

            {/* Moderation Panel: matches the positioning of Recent Posts. */}
            <div className="fixed right-6 top-22 hidden max-h-[calc(100vh-100px)] w-56.25 overflow-y-auto xl:block">
                {moderation}
            </div>
        </div>
    );
}
