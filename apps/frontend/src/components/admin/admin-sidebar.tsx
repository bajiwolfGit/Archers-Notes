/**
 * File: components/admin/admin-sidebar.tsx
 *
 * Description:
 * Provides the sidebar navigation for the Archer's Notes
 * Admin Dashboard.
 *
 * Features:
 * - "New Note" button (admins can post notes too).
 * - Highlights the currently active page.
 * - Badges: flagged notes on Notes, pending courses on Courses.
 * - Displays footer.
 */

"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";

import AdminSidebarFooter from "./admin-sidebar-footer";

import { useAdmin } from "@/context/admin-context";

interface NavigationItem {
    label: string;
    href: string;
    icon: string;
    badge?: number;
}

export default function AdminSidebar() {
    const pathname = usePathname();
    const { stats } = useAdmin();

    const navigation: NavigationItem[] = [
        {
            label: "Dashboard",
            href: "/admin",
            icon: "/assets/icons/home.svg",
        },
        {
            label: "Notes",
            href: "/admin/notes",
            icon: "/assets/icons/notes.svg",
            badge: stats?.flaggedNotes,
        },
        {
            label: "Courses",
            href: "/admin/courses",
            icon: "/assets/icons/courses.svg",
            badge: stats?.pendingCourses,
        },
        {
            label: "History",
            href: "/admin/history",
            icon: "/assets/icons/calendar.svg",
        },
        {
            label: "Quizzes",
            href: "/admin/quizzes",
            icon: "/assets/icons/quizbits.svg",
        },
    ];

    function isActive(href: string) {
        if (href === "/admin") {
            return pathname === "/admin";
        }

        return pathname.startsWith(href);
    }

    return (
        <aside className="flex min-h-[calc(100vh-73px)] w-65 flex-col border-r border-gray-200 bg-white px-4 py-6">

            {/* New Note Button */}
            <Link
                href="/admin/notes/new"
                className="flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-md bg-[#00A651] px-3 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#008F45]"
            >
                <Image
                    src="/assets/icons/create-post.svg"
                    alt=""
                    width={20}
                    height={20}
                    className="h-5 w-5 shrink-0 object-contain"
                />

                <span>New Note</span>
            </Link>

            <hr className="mt-6 mb-5 w-full border-0 border-t border-gray-200" />

            <div>
                <p className="mb-3 px-3 text-[11px] font-semibold tracking-wider text-gray-400">
                    OVERVIEW
                </p>

                <nav aria-label="Admin navigation" className="space-y-1">
                    {navigation.map((item) => {
                        const active = isActive(item.href);

                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                aria-current={active ? "page" : undefined}
                                className={`flex w-full items-center gap-3 rounded-md px-4 py-3 text-sm font-semibold transition-colors ${
                                    active
                                        ? "bg-[#E8F7EF] text-[#00A651]"
                                        : "text-[#303a36] hover:bg-gray-100"
                                }`}
                            >
                                <Image
                                    src={item.icon}
                                    alt=""
                                    width={20}
                                    height={20}
                                    className="h-5 w-5 shrink-0 object-contain"
                                />

                                <span className="flex-1">{item.label}</span>

                                {item.badge !== undefined && item.badge > 0 && (
                                    <span className="flex min-w-6 items-center justify-center rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-500">
                                        {item.badge}
                                    </span>
                                )}
                            </Link>
                        );
                    })}
                </nav>
            </div>

            <AdminSidebarFooter />
        </aside>
    );
}
