/**
 * File: app/admin/notes/new/page.tsx
 *
 * Description:
 * Lets an admin post a note, using the same editor as users.
 */

import AdminLayout from "@/components/admin/admin-layout";
import AdminNewNote from "@/components/admin/admin-new-note";

export default function AdminNewNotePage() {
    return (
        <AdminLayout>
            <AdminNewNote />
        </AdminLayout>
    );
}
