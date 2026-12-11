"use client";

/**
 * File: components/admin/admin-reports-queue.tsx
 *
 * Description:
 * Admin Reports page: every report on a note, a comment or a user profile,
 * loaded from the backend.
 *
 * Features:
 * - Filter by status (chips) and by type (Note / Comment / User).
 * - Bulk actions: Dismiss, Mark in review, Remove content.
 * - Click a row to review the report.
 * - Export the filtered list as CSV.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";

import AdminFilterDropdown, { toOptions } from "./admin-filter-dropdown";
import AdminStatusBadge from "./admin-status-badge";
import AdminToggleChip from "./admin-toggle-chip";
import AdminModal, { cancelButtonClass, dangerButtonClass } from "./admin-modal";

import { useAdmin } from "@/context/admin-context";
import {
	fetchModerationReports,
	setAdminNoteStatus,
	updateModerationReports,
} from "@/lib/admin-api";
import { deleteComment } from "@/lib/comments-api";

import {
	downloadCsv,
	formatRelativeTime,
	type ModerationReport,
	type ReportStatus,
} from "@/data/admin";

/** Status filter chips. */
const statusFilters: (ReportStatus | "All")[] = [
	"Open",
	"In Review",
	"Resolved",
	"Dismissed",
	"All",
];

/**
 * Removes what a report points to: hides nothing, deletes it.
 * Notes are soft-deleted (and their other open reports resolved); comments
 * are soft-deleted; a user report has no content to remove.
 */
export async function removeReportedContent(report: ModerationReport) {
	if (report.targetType === "Note" && report.postId) {
		await setAdminNoteStatus(report.postId, {
			status: "Removed",
			closeReports: true,
		});
	} else if (report.targetType === "Comment" && report.commentId) {
		await deleteComment(report.commentId);
	}
}

export default function AdminReportsQueue() {
	const router = useRouter();
	const { now, refreshStats } = useAdmin();

	const [reports, setReports] = useState<ModerationReport[]>([]);
	const [loaded, setLoaded] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);

	const [statusFilter, setStatusFilter] = useState<ReportStatus | "All">("Open");
	const [typeFilter, setTypeFilter] = useState("All");
	const [selectedIds, setSelectedIds] = useState<string[]>([]);
	const [confirmRemove, setConfirmRemove] = useState(false);

	const load = useCallback(async () => {
		try {
			setReports(await fetchModerationReports());
			setError(null);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Could not load reports.");
		} finally {
			setLoaded(true);
		}
	}, []);

	useEffect(() => {
		void load();
	}, [load]);

	const filteredReports = useMemo(
		() =>
			reports.filter(
				(report) =>
					(statusFilter === "All" || report.status === statusFilter) &&
					(typeFilter === "All" || report.targetType === typeFilter)
			),
		[reports, statusFilter, typeFilter]
	);

	const visibleSelectedIds = selectedIds.filter((id) =>
		filteredReports.some((report) => report.id === id)
	);

	const selectedReports = reports.filter((report) =>
		visibleSelectedIds.includes(report.id)
	);

	const allSelected =
		filteredReports.length > 0 &&
		visibleSelectedIds.length === filteredReports.length;

	function toggleSelected(id: string) {
		setSelectedIds((previous) =>
			previous.includes(id)
				? previous.filter((item) => item !== id)
				: [...previous, id]
		);
	}

	function toggleAll() {
		setSelectedIds(allSelected ? [] : filteredReports.map((report) => report.id));
	}

	/** Runs a bulk action, then reloads the list and the sidebar counts. */
	async function runBulk(action: () => Promise<unknown>) {
		if (busy) return;

		setBusy(true);
		setError(null);

		try {
			await action();
			setSelectedIds([]);
			setConfirmRemove(false);
			await load();
			void refreshStats();
		} catch (err) {
			setError(err instanceof Error ? err.message : "Could not update the reports.");
		} finally {
			setBusy(false);
		}
	}

	function handleDismiss() {
		void runBulk(() => updateModerationReports(visibleSelectedIds, "Dismissed"));
	}

	function handleMarkInReview() {
		void runBulk(() => updateModerationReports(visibleSelectedIds, "In Review"));
	}

	function handleRemoveContent() {
		void runBulk(async () => {
			for (const report of selectedReports) {
				await removeReportedContent(report);
			}
			await updateModerationReports(visibleSelectedIds, "Resolved");
		});
	}

	function handleExport() {
		downloadCsv(
			"reports.csv",
			["User", "Content", "Type", "Reason", "Details", "Reporter", "Reported At", "Status"],
			filteredReports.map((report) => [
				report.authorName,
				report.contentTitle,
				report.targetType,
				report.reason,
				report.details,
				report.reporterName,
				report.createdAt,
				report.status,
			])
		);
	}

	return (
		<>
			<div className="w-full px-6 py-6">

				<div className="mb-5 flex items-center justify-between gap-4">
					<h1 className="text-2xl font-semibold text-[#303a36]">Reports</h1>

					<button
						type="button"
						onClick={handleExport}
						disabled={filteredReports.length === 0}
						className="rounded-full border border-[#303a36] px-4 py-1.5 text-xs font-semibold text-[#303a36] transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
					>
						Export CSV
					</button>
				</div>

				{error && (
					<p role="alert" className="mb-4 rounded-md bg-red-50 px-4 py-2 text-xs text-red-600">
						{error}
					</p>
				)}

				<div className="mb-5 flex flex-wrap items-center gap-2">
					{statusFilters.map((status) => (
						<AdminToggleChip
							key={status}
							selected={statusFilter === status}
							onClick={() => setStatusFilter(status)}
						>
							{status}
						</AdminToggleChip>
					))}

					<AdminFilterDropdown
						label="Type"
						value={typeFilter}
						onChange={setTypeFilter}
						options={toOptions(["Note", "Comment", "User"])}
					/>
				</div>

				{visibleSelectedIds.length > 0 && (
					<div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-md border border-gray-200 bg-[#F7FAF8] px-5 py-3">
						<p className="text-sm font-semibold text-[#303a36]">
							{visibleSelectedIds.length} Selected
						</p>

						<div className="flex flex-wrap items-center gap-2">
							<button
								type="button"
								onClick={handleDismiss}
								disabled={busy}
								className="rounded-full bg-[#00A651] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#008F45] disabled:opacity-50"
							>
								Dismiss
							</button>
							<button
								type="button"
								onClick={handleMarkInReview}
								disabled={busy}
								className="rounded-full border border-[#303a36] px-4 py-1.5 text-xs font-semibold text-[#303a36] transition-colors hover:bg-gray-50 disabled:opacity-50"
							>
								Mark in review
							</button>
							<button
								type="button"
								onClick={() => setConfirmRemove(true)}
								disabled={busy}
								className="rounded-full bg-red-600 px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-50"
							>
								Remove Content
							</button>
						</div>
					</div>
				)}

				<div className="w-full overflow-x-auto">
					<table className="w-full border-collapse text-left">
						<thead>
							<tr className="border-b border-gray-200 text-xs font-semibold text-[#303a36]">
								<th className="w-10 px-2 py-4">
									<input
										type="checkbox"
										checked={allSelected}
										onChange={toggleAll}
										aria-label="Select all reports"
										className="h-4 w-4 accent-[#00A651]"
									/>
								</th>
								<th className="px-2 py-4">User</th>
								<th className="px-2 py-4">Content</th>
								<th className="px-2 py-4">Type</th>
								<th className="px-2 py-4">Reason</th>
								<th className="px-2 py-4">Reporter</th>
								<th className="px-2 py-4">Time</th>
								<th className="px-2 py-4">Status</th>
							</tr>
						</thead>

						<tbody>
							{filteredReports.map((report) => {
								const isSelected = visibleSelectedIds.includes(report.id);

								return (
									<tr
										key={report.id}
										onClick={() => router.push(`/admin/reports/${report.id}`)}
										className={`cursor-pointer border-b border-gray-100 text-xs text-[#303a36] transition-colors ${
											isSelected ? "bg-gray-100" : "hover:bg-gray-50"
										}`}
									>
										<td
											className="px-2 py-4"
											onClick={(event) => event.stopPropagation()}
										>
											<input
												type="checkbox"
												checked={isSelected}
												onChange={() => toggleSelected(report.id)}
												aria-label={`Select report on ${report.contentTitle}`}
												className="h-4 w-4 accent-[#00A651]"
											/>
										</td>
										<td className="px-2 py-4">
											<div className="flex items-center gap-2">
												<Image
													src={report.reportedUser?.avatar_url || "/assets/icons/profile.svg"}
													alt=""
													width={26}
													height={26}
													unoptimized={Boolean(report.reportedUser?.avatar_url)}
													className="h-6.5 w-6.5 shrink-0 rounded-full object-cover"
												/>
												<span className="font-semibold">{report.authorName}</span>
											</div>
										</td>
										<td className="max-w-[200px] px-2 py-4 font-semibold">
											{report.contentTitle}
										</td>
										<td className="px-2 py-4">{report.targetType}</td>
										<td className="max-w-[160px] px-2 py-4">{report.reason}</td>
										<td className="px-2 py-4">{report.reporterName}</td>
										<td className="whitespace-nowrap px-2 py-4">
											{formatRelativeTime(report.createdAt, now)}
										</td>
										<td className="px-2 py-4">
											<AdminStatusBadge status={report.status} />
										</td>
									</tr>
								);
							})}
						</tbody>
					</table>

					{loaded && filteredReports.length === 0 && (
						<div className="py-12 text-center text-sm text-gray-500">
							No reports match these filters.
						</div>
					)}
				</div>

				<p className="mt-4 text-xs text-gray-400">
					{loaded ? `${filteredReports.length} reports found` : "Loading reports..."}
				</p>
			</div>

			{confirmRemove && (
				<AdminModal
					title={`Remove content for ${visibleSelectedIds.length} ${
						visibleSelectedIds.length === 1 ? "report" : "reports"
					}?`}
					onClose={() => setConfirmRemove(false)}
					footer={
						<>
							<button
								type="button"
								onClick={() => setConfirmRemove(false)}
								className={cancelButtonClass}
							>
								Cancel
							</button>
							<button
								type="button"
								onClick={handleRemoveContent}
								disabled={busy}
								className={dangerButtonClass}
							>
								{busy ? "Removing..." : "Remove Content"}
							</button>
						</>
					}
				>
					<ul className="space-y-1 text-sm text-gray-600">
						{selectedReports.map((report) => (
							<li key={report.id}>
								• {report.contentTitle}{" "}
								<span className="text-xs text-gray-400">
									({report.targetType}, {report.reason})
								</span>
							</li>
						))}
					</ul>
					<p className="text-xs text-gray-400">
						Reported notes and comments are removed (notes can be restored
						from the Notes page). User reports have no content to remove and
						are only marked resolved.
					</p>
				</AdminModal>
			)}
		</>
	);
}
