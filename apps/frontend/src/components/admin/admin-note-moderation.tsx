/**
 * File: components/admin/admin-note-moderation.tsx
 *
 * Description:
 * Shows a note's status and the reports filed against it, with the
 * admin actions underneath.
 */

"use client";

import AdminNoteActions from "@/components/admin/admin-note-actions";
import AdminStatusBadge from "@/components/admin/admin-status-badge";

import type { Post } from "@/components/home/post-card";
import { useAdmin } from "@/context/admin-context";
import type { AdminNoteDetails } from "@/lib/admin-api";
import {
    formatRelativeTime,
    isOpenReport,
    type AdminNoteReport,
    type NoteModerationStatus,
} from "@/data/admin";

interface AdminNoteModerationProps {
    post: Post;
    status: NoteModerationStatus;
    reports: AdminNoteReport[];
    onChanged: (details: AdminNoteDetails) => void;
    onEdited: () => void;
}

const statusStyles: Record<NoteModerationStatus, string> = {
    Live: "bg-green-100 text-green-700",
    Hidden: "bg-gray-200 text-gray-700",
    Removed: "bg-red-200 text-red-700",
    "In Review": "bg-amber-100 text-amber-700",
    Draft: "bg-gray-100 text-gray-500",
};

export default function AdminNoteModeration({
    post,
    status,
    reports,
    onChanged,
    onEdited,
}: AdminNoteModerationProps) {
    const { now } = useAdmin();

    const openReports = reports.filter(isOpenReport);

    return (
        <aside className="w-full rounded-md border border-gray-200 bg-white p-5">

            <h2 className="text-sm font-semibold text-[#303a36]">
                Moderation
            </h2>

            {/* Status */}
            <div className="mt-3 flex flex-wrap items-center gap-2">
                <span
                    className={`rounded-full px-3 py-1 text-[10px] font-semibold ${statusStyles[status]}`}
                >
                    {status}
                </span>

                {openReports.length > 0 && (
                    <span className="rounded-full bg-red-500 px-3 py-1 text-[10px] font-semibold text-white">
                        Flagged
                    </span>
                )}

                <span className="text-xs text-gray-500">
                    {openReports.length} open{" "}
                    {openReports.length === 1 ? "report" : "reports"}
                </span>
            </div>

            <hr className="my-4 border-gray-200" />

            {/* Reports */}
            <h3 className="mb-3 text-xs font-semibold text-[#303a36]">
                Reports
            </h3>

            {reports.length === 0 ? (
                <p className="text-xs text-gray-400">No reports on this note.</p>
            ) : (
                <div className="max-h-60 space-y-2 overflow-y-auto">
                    {reports.map((report) => (
                        <div
                            key={report.id}
                            className="rounded-md border border-gray-200 p-3"
                        >
                            <div className="flex items-start justify-between gap-2">
                                <p className="text-xs font-medium text-[#303a36]">
                                    {report.reason}
                                </p>
                                <AdminStatusBadge status={report.status} />
                            </div>
                            {report.details && (
                                <p className="mt-1 text-[11px] text-gray-600">
                                    &ldquo;{report.details}&rdquo;
                                </p>
                            )}
                            <p className="mt-1 text-[11px] text-gray-400">
                                By {report.reporter} ·{" "}
                                {formatRelativeTime(report.createdAt, now)} ago
                            </p>
                        </div>
                    ))}
                </div>
            )}

            <hr className="my-5 border-gray-200" />

            <h3 className="mb-3 text-xs font-semibold text-[#303a36]">
                Actions
            </h3>

            <AdminNoteActions
                post={post}
                status={status}
                openReports={openReports.length}
                onChanged={onChanged}
                onEdited={onEdited}
            />
        </aside>
    );
}
