/**
 * File: components/admin/admin-note-actions.tsx
 *
 * Description:
 * Administrative actions for any user's note.
 *
 * Features:
 * - Edits the note in the same editor users post with.
 * - Approves notes (keeps them live and dismisses open reports).
 * - Hides and unhides notes.
 * - Removes notes (soft delete) and restores them.
 */

"use client";

import { useState } from "react";

import PostNotesModal from "@/components/posts/post-notes-modal";
import RemoveNoteModal, {
    type RemovalDetails,
} from "@/components/admin/remove-note-modal";

import type { Post } from "@/components/home/post-card";
import { useAdmin } from "@/context/admin-context";
import {
    setAdminNoteStatus,
    type AdminNoteDetails,
} from "@/lib/admin-api";

import type { NoteModerationStatus } from "@/data/admin";

interface AdminNoteActionsProps {
    post: Post;
    status: NoteModerationStatus;
    openReports: number;
    /** Called with the note's new details after a status change. */
    onChanged: (details: AdminNoteDetails) => void;
    /** Called after the note was edited, to reload it. */
    onEdited: () => void;
}

export default function AdminNoteActions({
    post,
    status,
    openReports,
    onChanged,
    onEdited,
}: AdminNoteActionsProps) {
    const { refreshStats } = useAdmin();

    const [isEditOpen, setIsEditOpen] = useState(false);
    const [isRemoveModalOpen, setIsRemoveModalOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const noteId = String(post.id);
    const removed = status === "Removed";
    const approved = status === "Live" && openReports === 0;

    async function changeStatus(
        next: "Live" | "Hidden" | "Removed",
        closeReports = false
    ) {
        onChanged(await setAdminNoteStatus(noteId, { status: next, closeReports }));
        void refreshStats();
    }

    async function run(action: () => Promise<void>) {
        if (busy) return;

        setBusy(true);
        setError(null);

        try {
            await action();
        } catch (err) {
            setError(err instanceof Error ? err.message : "Something went wrong.");
        } finally {
            setBusy(false);
        }
    }

    async function handleConfirmRemove(details: RemovalDetails) {
        await changeStatus(
            details.mode === "hide" ? "Hidden" : "Removed",
            details.closeReports
        );
    }

    return (
        <>
            <div className="flex w-full flex-col gap-2">

                {/* Approve Note */}
                <button
                    type="button"
                    onClick={() => void run(() => changeStatus("Live", true))}
                    disabled={busy || approved || removed}
                    className="flex w-full items-center justify-center rounded-md bg-[#00A651] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#008F45] disabled:cursor-not-allowed disabled:opacity-50"
                >
                    {approved ? "Approved" : "Approve Note"}
                </button>

                {/* Edit Note */}
                <button
                    type="button"
                    onClick={() => setIsEditOpen(true)}
                    disabled={busy || removed}
                    className="flex w-full items-center justify-center rounded-md border border-gray-200 bg-white px-4 py-2.5 text-xs font-semibold text-[#303a36] transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                    Edit Note
                </button>

                {/* Hide / Unhide Note */}
                <button
                    type="button"
                    onClick={() =>
                        void run(() => changeStatus(status === "Hidden" ? "Live" : "Hidden"))
                    }
                    disabled={busy || removed}
                    className="flex w-full items-center justify-center rounded-md border border-gray-200 bg-white px-4 py-2.5 text-xs font-semibold text-[#303a36] transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                    {status === "Hidden" ? "Unhide Note" : "Hide Note"}
                </button>

                {/* Remove / Restore Note */}
                {removed ? (
                    <button
                        type="button"
                        onClick={() => void run(() => changeStatus("Live"))}
                        disabled={busy}
                        className="flex w-full items-center justify-center rounded-md border border-[#00A651] bg-white px-4 py-2.5 text-xs font-semibold text-[#00A651] transition-colors hover:bg-green-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        Restore Note
                    </button>
                ) : (
                    <button
                        type="button"
                        onClick={() => setIsRemoveModalOpen(true)}
                        disabled={busy}
                        className="flex w-full items-center justify-center rounded-md border border-red-400 bg-white px-4 py-2.5 text-xs font-semibold text-red-500 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        Remove Note
                    </button>
                )}

                {error && (
                    <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-600">
                        {error}
                    </p>
                )}
            </div>

            {isEditOpen && (
                <PostNotesModal
                    editingPost={post}
                    onClose={() => {
                        setIsEditOpen(false);
                        onEdited();
                    }}
                />
            )}

            <RemoveNoteModal
                isOpen={isRemoveModalOpen}
                onClose={() => setIsRemoveModalOpen(false)}
                onConfirm={handleConfirmRemove}
                noteTitle={post.title}
                authorName={post.name}
                likes={post.likes}
                comments={post.comments}
            />
        </>
    );
}
