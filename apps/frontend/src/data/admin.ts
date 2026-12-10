/**
 * File: data/admin.ts
 *
 * Types and formatting helpers shared by the admin pages. The data itself
 * comes from the backend (see lib/admin-api.ts and context/admin-context.tsx).
 */

export type ReportStatus = "Open" | "In Review" | "Resolved" | "Dismissed";

/** Used by the shared status badge. */
export type UserStatus = "Active" | "Suspended";

/** Moderation status of a note, as shown in the admin pages. */
export type NoteModerationStatus = "Live" | "Hidden" | "Removed" | "In Review" | "Draft";

export interface AdminNote {
	id: string;
	title: string;
	content: string;
	author: { id: string; name: string };
	course: string;
	createdAt: string;
	updatedAt: string;
	likes: number;
	comments: number;
	attachments: number;
	status: NoteModerationStatus;
	openReports: number;
}

/** A report filed against a note. */
export interface AdminNoteReport {
	id: string;
	reason: string;
	details: string;
	reporter: string;
	createdAt: string;
	status: ReportStatus;
}

export interface AdminCourse {
	id: number;
	code: string;
	name: string;
	college: string;
	collegeId: number;
	/** Pending courses were added by students and cannot be posted under yet. */
	status: "Verified" | "Pending";
	createdBy: string | null;
	notes: number;
	students: number;
}

export interface AdminCollege {
	college_id: number;
	name: string;
}

export interface AdminStats {
	flaggedNotes: number;
	openReports: number;
	notesPostedToday: number;
	pendingCourses: number;
	newUsers: number;
}

/** One row of the History tab: who made which post and when. */
export interface HistoryEntry {
	id: string;
	title: string;
	author: { id: string; name: string; username: string };
	course: string;
	status: NoteModerationStatus;
	createdAt: string;
	updatedAt: string;
	edited: boolean;
}

export function isOpenReport(report: { status: ReportStatus }) {
	return report.status === "Open" || report.status === "In Review";
}

export function formatRelativeTime(iso: string, now: number): string {
	const elapsed = Math.max(0, now - new Date(iso).getTime());
	const minutes = Math.floor(elapsed / 60000);

	if (minutes < 1) return "Just now";
	if (minutes < 60) return `${minutes} min`;

	const hours = Math.floor(minutes / 60);
	if (hours < 24) return `${hours} hr`;

	const days = Math.floor(hours / 24);
	if (days < 7) return `${days} ${days === 1 ? "day" : "days"}`;

	const weeks = Math.floor(days / 7);
	if (days < 30) return `${weeks} ${weeks === 1 ? "week" : "weeks"}`;

	const months = Math.floor(days / 30);
	if (months < 12) return `${months} ${months === 1 ? "month" : "months"}`;

	const years = Math.floor(days / 365);
	return `${years} ${years === 1 ? "year" : "years"}`;
}

export function formatMonthYear(iso: string): string {
	return new Date(iso).toLocaleDateString("en-US", {
		month: "short",
		year: "numeric",
	});
}

export function downloadCsv(
	filename: string,
	headers: string[],
	rows: (string | number)[][]
) {
	const escape = (value: string | number) => {
		let text = String(value);

		if (/^[=+\-@]/.test(text)) text = `'${text}`;

		return `"${text.replace(/"/g, '""')}"`;
	};

	const csv = [headers, ...rows]
		.map((row) => row.map(escape).join(","))
		.join("\n");

	const url = URL.createObjectURL(
		new Blob([csv], { type: "text/csv;charset=utf-8" })
	);

	const link = document.createElement("a");
	link.href = url;
	link.download = filename;
	link.click();

	URL.revokeObjectURL(url);
}
