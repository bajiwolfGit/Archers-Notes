/**
 * File: components/admin/admin-layout.tsx
 *
 * Description:
 * Provides the shared layout for the Admin Dashboard.
 *
 * Features:
 * - Reuses the application's existing Navbar.
 * - Displays an independently scrollable admin sidebar.
 * - Manages the Post Announcement modal.
 * - Stores published announcements in local React state.
 * - Provides shared admin data (users, reports, activity log).
 * - Provides shared quiz data for the Quizzes directory.
 * - Sends signed-out visitors to the landing page and non-admins to /main.
 */

"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";

import { authClient } from "@/lib/auth-client";
import { PostsProvider } from "@/context/posts-context";
import { AdminProvider, useAdmin } from "@/context/admin-context";
import { QuizzesProvider } from "@/context/quizzes-context";
import { SavedNotesProvider } from "@/context/saved-notes-context";
import Navbar from "@/components/layout/navbar";
import AdminSidebar from "./admin-sidebar";

import PostAnnouncementModal, {
    type Announcement,
} from "./post-announcement-modal";

interface AdminLayoutProps {
    children: ReactNode;
}

export default function AdminLayout({
    children,
}: AdminLayoutProps) {
    const router = useRouter();
    const { data: session, isPending } = authClient.useSession();

    // Signed-out visitors go to the landing page.
    useEffect(() => {
        if (!isPending && !session?.user) {
            router.replace("/");
        }
    }, [session, isPending, router]);

    if (isPending || !session?.user) {
        return null;
    }

    return (
        <PostsProvider>
            <QuizzesProvider>
            <AdminProvider>
            <SavedNotesProvider>
            <AdminGate>
                <AdminLayoutContent>{children}</AdminLayoutContent>
            </AdminGate>
            </SavedNotesProvider>
            </AdminProvider>
            </QuizzesProvider>
        </PostsProvider>
    );
}

/** Renders the admin pages only for admins; everyone else goes to /main. */
function AdminGate({ children }: { children: ReactNode }) {
    const router = useRouter();
    const { access } = useAdmin();

    useEffect(() => {
        if (access === "denied") {
            router.replace("/main");
        }
    }, [access, router]);

    if (access !== "allowed") {
        return null;
    }

    return <>{children}</>;
}

function AdminLayoutContent({ children }: AdminLayoutProps) {
    const { loadError } = useAdmin();
    const [showLoadError, setShowLoadError] = useState(true);

    // Controls the announcement modal.
    const [announcementModalOpen, setAnnouncementModalOpen] =
        useState(false);

    // Stores announcements during the current session.
    const [announcements, setAnnouncements] =
        useState<Announcement[]>([]);

    /**
     * Handle Publish Announcement
     *
     * Adds the announcement to local state.
     */
    function handlePublishAnnouncement(
        announcement: Announcement
    ) {
        setAnnouncements((previous) => [
            announcement,
            ...previous,
        ]);

        console.log(
            "Announcement saved locally:",
            announcement
        );
    }

    return (
            <div className="min-h-screen bg-white">

                {/* Shared Navbar */}
                <div className="sticky top-0 z-50 bg-white">
                    <Navbar isAdmin />
                </div>

                {/* Admin Layout */}
                <div className="flex">

                    {/* Admin Sidebar */}
                    <div className="sidebar-scroll sticky top-18.25 h-[calc(100vh-73px)] shrink-0 overflow-y-auto">
                        <AdminSidebar
                            onOpenAnnouncement={() =>
                                setAnnouncementModalOpen(true)
                            }
                        />
                    </div>

                    {/* Main Content */}
                    <main className="min-w-0 flex-1">
                        {loadError && showLoadError && (
                            <div
                                role="alert"
                                className="mx-6 mt-4 flex items-center justify-between gap-3 rounded-md bg-red-50 px-4 py-2 text-xs text-red-600"
                            >
                                <span>Some admin data could not be loaded: {loadError}</span>
                                <button
                                    type="button"
                                    onClick={() => setShowLoadError(false)}
                                    className="font-semibold hover:underline"
                                >
                                    Dismiss
                                </button>
                            </div>
                        )}

                        {children}
                    </main>
                </div>

                {/* Announcement Modal */}
                {announcementModalOpen && (
                    <PostAnnouncementModal
                        onClose={() =>
                            setAnnouncementModalOpen(false)
                        }
                        onPublish={handlePublishAnnouncement}
                    />
                )}
            </div>
    );
}
