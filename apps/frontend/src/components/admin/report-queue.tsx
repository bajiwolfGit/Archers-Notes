/**
 * File: components/admin/report-queue.tsx
 *
 * Description:
 * Dashboard side panel: courses waiting to be verified.
 */

"use client";

import Link from "next/link";

import { useAdmin } from "@/context/admin-context";

export default function ReportQueue() {
    const { courses, loaded } = useAdmin();

    const pending = courses.filter((course) => course.status === "Pending");

    return (
        <aside className="rounded-[10px] border border-gray-200 bg-white p-4">

            <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#303a36]">
                    Courses to Verify
                </h2>

                <Link
                    href="/admin/courses?tab=pending"
                    className="text-xs font-semibold text-green-600 hover:underline"
                >
                    View All
                </Link>
            </div>

            <div className="space-y-3">
                {loaded && pending.length === 0 && (
                    <p className="text-xs text-gray-400">Nothing to verify.</p>
                )}

                {pending.slice(0, 6).map((course) => (
                    <Link
                        key={course.id}
                        href="/admin/courses?tab=pending"
                        className="block rounded-[10px] border border-gray-200 p-3 transition-colors hover:bg-gray-50"
                    >
                        <p className="text-xs font-medium text-[#303a36]">
                            {course.code} · {course.college}
                        </p>
                        <p className="mt-1 line-clamp-2 text-[11px] text-gray-400">
                            {course.name}
                            {course.createdBy && ` · added by ${course.createdBy}`}
                        </p>
                    </Link>
                ))}
            </div>
        </aside>
    );
}
