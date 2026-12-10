/**
 * File: components/admin/admin-layout.tsx
 *
 * Description:
 * Provides the shared layout for the Admin Dashboard.
 *
 * Features:
 * - Sends signed-out visitors to the landing page and non-admins to /main.
 * - Reuses the application's existing Navbar.
 * - Displays an independently scrollable admin sidebar.
 * - Provides shared admin data (stats, colleges, courses).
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

interface AdminLayoutProps {
    children: ReactNode;
}

export default function AdminLayout({ children }: AdminLayoutProps) {
    const router = useRouter();
    const { data: session, isPending } = authClient.useSession();

    useEffect(() => {
        if (!isPending && !session?.user) {
            router.replace("/");
        }
    }, [session, isPending, router]);

    if (isPending || !session?.user) {
        return null;
    }

    return (
        <AdminProvider>
            <AdminGate>
                <PostsProvider>
                    <QuizzesProvider>
                        <SavedNotesProvider>
                            <AdminLayoutContent>{children}</AdminLayoutContent>
                        </SavedNotesProvider>
                    </QuizzesProvider>
                </PostsProvider>
            </AdminGate>
        </AdminProvider>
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
                    <AdminSidebar />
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

            
        </div>
    );
}
