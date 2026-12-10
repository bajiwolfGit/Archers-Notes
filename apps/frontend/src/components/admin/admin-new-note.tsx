/**
 * File: components/admin/admin-new-note.tsx
 *
 * Description:
 * Opens the note editor for an admin. The admin is the note's author.
 * Closing the editor returns to the Notes directory.
 */

"use client";

import { useRouter } from "next/navigation";

import PostNotesModal from "@/components/posts/post-notes-modal";

export default function AdminNewNote() {
    const router = useRouter();

    return (
        <PostNotesModal onClose={() => router.push("/admin/notes")} />
    );
}
