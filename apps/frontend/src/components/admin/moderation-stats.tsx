
/**
 * File: components/admin/moderation-stats.tsx
 *
 * Description:
 * Displays moderation statistics for the Admin Dashboard.
 */

interface ModerationStatsProps {
    flaggedNotes: number;
    notesPostedToday: number;
    pendingCourses: number;
    newUsers: number;
}

export default function ModerationStats({
    flaggedNotes,
    notesPostedToday,
    pendingCourses,
    newUsers,
}: ModerationStatsProps) {
    const stats = [
        { label: "Flagged notes", value: flaggedNotes },
        { label: "Notes posted today", value: notesPostedToday },
        { label: "Courses to verify", value: pendingCourses },
        { label: "New users, 7 days", value: newUsers },
    ];

    return (
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {stats.map((stat) => (
                <div
                    key={stat.label}
                    className="rounded-[10px] border border-gray-200 bg-white px-4 py-4"
                >
                    <p className="text-2xl font-bold text-[#303a36]">
                        {stat.value}
                    </p>

                    <p className="mt-1 text-xs text-gray-500">
                        {stat.label}
                    </p>
                </div>
            ))}
        </div>
    );
}
