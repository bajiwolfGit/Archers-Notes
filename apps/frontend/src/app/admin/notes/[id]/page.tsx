/**
 * File: app/admin/notes/[id]/page.tsx
 *
 * Description:
 * Displays a user-created note in the admin moderation workspace,
 * with its reports and moderation actions.
 */

import AdminLayout from "@/components/admin/admin-layout";
import AdminNoteView from "@/components/admin/admin-note-view";

interface AdminNotePageProps {
    params: Promise<{ id: string }>;
}

export default async function AdminNotePage({
    params,
}: AdminNotePageProps) {
    const { id } = await params;

    return (
        <AdminLayout>
            <AdminNoteView noteId={id} />
        </AdminLayout>
    );
}
