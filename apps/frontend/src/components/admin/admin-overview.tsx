/**
 * File: components/admin/admin-overview.tsx
 *
 * Description:
 * Displays the Admin Dashboard's moderation overview: statistics,
 * the moderation feed and the report queue.
 */

"use client";

import ModerationStats from "./moderation-stats";
import ModerationFeed from "./moderation-feed";
import ReportQueue from "./report-queue";

import { useAdmin } from "@/context/admin-context";

export default function AdminOverview() {
    const { stats } = useAdmin();

    return (
        <div className="w-full px-6 py-6">

            {/* Page Title */}
            <h1 className="mb-6 text-2xl font-semibold text-[#303a36]">
                Moderation Overview
            </h1>

            {/* Dashboard Layout */}
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_230px]">

                {/* Main Moderation Section */}
                <div className="min-w-0 space-y-5">

                    {/* Moderation Statistics */}
                    <ModerationStats
                        flaggedNotes={stats?.flaggedNotes ?? 0}
                        notesPostedToday={stats?.notesPostedToday ?? 0}
                        pendingCourses={stats?.pendingCourses ?? 0}
                        newUsers={stats?.newUsers ?? 0}
                    />

                    {/* Moderation Feed */}
                    <ModerationFeed />
                </div>

                {/* Courses waiting for verification */}
                <div className="min-w-0">
                    <ReportQueue />
                </div>
            </div>
        </div>
    );
}
