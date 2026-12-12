/**
 * File: lib/admin-api.ts
 *
 * Description:
 * Requests to the backend's /admin endpoints (admins only).
 */

import { request, type ApiPost } from "@/lib/posts-api";

import type {
	AdminCollege,
	AdminCourse,
	AdminNote,
	AdminNoteReport,
	AdminStats,
	HistoryEntry,
	ModerationReport,
	ReportStatus,
	NoteModerationStatus,
} from "@/data/admin";

const json = (body: unknown): RequestInit => ({ body: JSON.stringify(body) });
 
// ---------- Overview ----------

/** The signed-in admin. Fails with 403 for non-admins. */
export function fetchAdminMe(): Promise<{ id: string; name: string }> {
	return request("/admin/me", { cache: "no-store" });
}

export function fetchAdminStats(): Promise<AdminStats> {
	return request("/admin/stats", { cache: "no-store" });
}

// ---------- Notes ----------

export interface AdminNoteDetails {
	post: ApiPost;
	moderationStatus: NoteModerationStatus;
	reports: AdminNoteReport[];
}

export function fetchAdminNotes(): Promise<AdminNote[]> {
	return request("/admin/notes", { cache: "no-store" });
}

export function fetchAdminNote(id: string): Promise<AdminNoteDetails> {
	return request(`/admin/notes/${id}`, { cache: "no-store" });
}

/** Live / Hidden / Removed ("Removed" is the delete; it can be restored). */
export function setAdminNoteStatus(
	id: string,
	payload: { status: "Live" | "Hidden" | "Removed"; closeReports?: boolean }
): Promise<AdminNoteDetails> {
	return request(`/admin/notes/${id}/status`, {
		method: "PATCH",
		...json(payload),
	});
}

// ---------- Reports ----------

/** Every report (notes, comments and user profiles), newest first. */
export function fetchModerationReports(): Promise<ModerationReport[]> {
	return request("/admin/reports", { cache: "no-store" });
}

export function fetchModerationReport(id: string): Promise<ModerationReport> {
	return request(`/admin/reports/${id}`, { cache: "no-store" });
}

/** Sets the status of one or many reports. Returns the updated list. */
export function updateModerationReports(
	ids: string[],
	status: ReportStatus
): Promise<ModerationReport[]> {
	return request("/admin/reports", { method: "PATCH", ...json({ ids, status }) });
}

// ---------- History ----------

export function fetchAdminHistory(): Promise<HistoryEntry[]> {
	return request("/admin/history", { cache: "no-store" });
}

// ---------- Courses ----------

export interface SaveCoursePayload {
	code: string;
	name: string;
	college: string;
}

export function fetchAdminColleges(): Promise<AdminCollege[]> {
	return request("/admin/colleges", { cache: "no-store" });
}

export function fetchAdminCourses(): Promise<AdminCourse[]> {
	return request("/admin/courses", { cache: "no-store" });
}

export function createAdminCourse(payload: SaveCoursePayload): Promise<AdminCourse[]> {
	return request("/admin/courses", { method: "POST", ...json(payload) });
}

export function updateAdminCourse(
	id: number,
	payload: SaveCoursePayload
): Promise<AdminCourse[]> {
	return request(`/admin/courses/${id}`, { method: "PATCH", ...json(payload) });
}

export function setAdminCourseStatus(
	id: number,
	status: "Verified" | "Pending"
): Promise<AdminCourse[]> {
	return request(`/admin/courses/${id}/status`, {
		method: "PATCH",
		...json({ status }),
	});
}

export function mergeAdminCourses(
	targetId: number,
	sourceIds: number[]
): Promise<AdminCourse[]> {
	return request("/admin/courses/merge", {
		method: "POST",
		...json({ targetId, sourceIds }),
	});
}

export interface MergeCoursesPayload extends SaveCoursePayload {
	/** Courses folded into the new course. The backend unverifies them. */
	sourceIds: number[];
}

/** Creates a new course from the payload and merges every source course into it. */
export function mergeCoursesIntoNew(
	payload: MergeCoursesPayload
): Promise<AdminCourse[]> {
	return request("/admin/courses/merge", { method: "POST", ...json(payload) });
}

export function deleteAdminCourse(
	id: number,
	moveTo?: number
): Promise<AdminCourse[]> {
	const query = moveTo !== undefined ? `?moveTo=${moveTo}` : "";

	return request(`/admin/courses/${id}${query}`, { method: "DELETE" });
}
