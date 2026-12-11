"use client";

/**
 * File: components/admin/admin-report-review.tsx
 *
 * Description:
 * Review one report: the reported note, comment or user profile next to
 * the report's details and the admin actions.
 *
 * Actions:
 * - Dismiss, Mark in review, Mark resolved (report status)
 * - Remove the reported note or comment (and resolve the report)
 * - Links to the note's moderation page or the reported user's profile
 */

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";

import PostDetails from "@/components/posts/post-details";
import AdminStatusBadge from "./admin-status-badge";
import AdminModal, { cancelButtonClass, dangerButtonClass } from "./admin-modal";
import { removeReportedContent } from "./admin-reports-queue";

import type { Post } from "@/components/home/post-card";
import { useAdmin } from "@/context/admin-context";
import {
	fetchAdminNote,
	fetchModerationReport,
	updateModerationReports,
} from "@/lib/admin-api";
import { toPost } from "@/lib/posts-api";
import {
	formatRelativeTime,
	type ModerationReport,
	type ReportStatus,
} from "@/data/admin";

interface AdminReportReviewProps {
	reportId: string;
}

export default function AdminReportReview({ reportId }: AdminReportReviewProps) {
	const [report, setReport] = useState<ModerationReport | null>(null);
	const [error, setError] = useState<string | null>(null);

	const load = useCallback(async () => {
		try {
			setReport(await fetchModerationReport(reportId));
		} catch (err) {
			setError(err instanceof Error ? err.message : "Report not found.");
		}
	}, [reportId]);

	useEffect(() => {
		void load();
	}, [load]);

	if (error) {
		return (
			<div className="mx-auto w-full max-w-[480px] px-6 py-20 text-center">
				<h1 className="text-lg font-semibold text-[#303a36]">Report not found</h1>
				<p className="mt-2 text-sm text-gray-500">{error}</p>
				<Link
					href="/admin/reports"
					className="mt-6 inline-block rounded-full border border-[#00A651] px-6 py-2 text-sm text-[#00A651] hover:bg-green-50"
				>
					Back to Reports
				</Link>
			</div>
		);
	}

	if (!report) return null;

	return <AdminReportReviewContent key={report.id} report={report} onChanged={load} />;
}

function AdminReportReviewContent({
	report,
	onChanged,
}: {
	report: ModerationReport;
	onChanged: () => Promise<void>;
}) {
	const router = useRouter();
	const { now, refreshStats } = useAdmin();

	const [busy, setBusy] = useState(false);
	const [actionError, setActionError] = useState<string | null>(null);
	const [confirmRemove, setConfirmRemove] = useState(false);

	// The note the report is about (or the note a reported comment is on)
	const [post, setPost] = useState<Post | null>(null);
	const [postLoading, setPostLoading] = useState(Boolean(report.postId));

	useEffect(() => {
		if (!report.postId) return;

		let cancelled = false;

		fetchAdminNote(report.postId)
			.then((details) => !cancelled && setPost(toPost(details.post)))
			.catch(() => !cancelled && setPost(null))
			.finally(() => !cancelled && setPostLoading(false));

		return () => {
			cancelled = true;
		};
	}, [report.postId]);

	const isClosed = report.status === "Resolved" || report.status === "Dismissed";
	const isUser = report.targetType === "User";
	const contentRemoved = report.contentStatus === "Removed";

	async function run(action: () => Promise<unknown>) {
		if (busy) return;

		setBusy(true);
		setActionError(null);

		try {
			await action();
			setConfirmRemove(false);
			await onChanged();
			void refreshStats();
		} catch (err) {
			setActionError(err instanceof Error ? err.message : "Something went wrong.");
		} finally {
			setBusy(false);
		}
	}

	function setStatus(status: ReportStatus) {
		void run(() => updateModerationReports([report.id], status));
	}

	function handleRemove() {
		void run(async () => {
			await removeReportedContent(report);
			await updateModerationReports([report.id], "Resolved");
		});
	}

	const adminActions = (
		<div className="flex flex-wrap items-center justify-between gap-2">
			<p className="text-xs font-semibold text-[#303a36]">Admin actions</p>

			<div className="flex flex-wrap items-center gap-2">
				<button
					type="button"
					onClick={() => setStatus("Dismissed")}
					disabled={isClosed || busy}
					className="rounded-full bg-[#00A651] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#008F45] disabled:cursor-not-allowed disabled:opacity-40"
				>
					Dismiss
				</button>
				<button
					type="button"
					onClick={() => setStatus("In Review")}
					disabled={isClosed || busy || report.status === "In Review"}
					className="rounded-full border border-[#303a36] px-4 py-1.5 text-xs font-semibold text-[#303a36] transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
				>
					Mark in review
				</button>
				<button
					type="button"
					onClick={() => setStatus("Resolved")}
					disabled={isClosed || busy}
					className="rounded-full border border-[#00A651] px-4 py-1.5 text-xs font-semibold text-[#00A651] transition-colors hover:bg-green-50 disabled:cursor-not-allowed disabled:opacity-40"
				>
					Mark resolved
				</button>
				{!isUser && (
					<button
						type="button"
						onClick={() => setConfirmRemove(true)}
						disabled={busy || contentRemoved}
						className="rounded-full bg-red-500 px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-40"
					>
						{report.targetType === "Comment" ? "Remove Comment" : "Remove Note"}
					</button>
				)}
				{isClosed && (
					<button
						type="button"
						onClick={() => setStatus("Open")}
						disabled={busy}
						className="rounded-full border border-gray-300 px-4 py-1.5 text-xs font-semibold text-[#303a36] transition-colors hover:bg-gray-50 disabled:opacity-40"
					>
						Reopen
					</button>
				)}
			</div>
		</div>
	);

	const detailsPanel = (
		<aside className="w-full rounded-md border border-gray-200 bg-white p-5">
			<div className="flex items-center justify-between gap-2">
				<h2 className="text-sm font-semibold text-[#303a36]">Report Details</h2>
				<AdminStatusBadge status={report.status} />
			</div>

			<div className="mt-4 rounded-md border border-gray-200 p-3">
				<p className="text-xs font-semibold text-[#303a36]">Reason: {report.reason}</p>
				<p className="mt-1 text-[11px] text-gray-400">
					{report.targetType} report by {report.reporterName} ·{" "}
					{formatRelativeTime(report.createdAt, now)} ago
				</p>
				{report.details && (
					<p className="mt-2 text-xs text-gray-600">&ldquo;{report.details}&rdquo;</p>
				)}
			</div>

			{report.contentStatus && report.contentStatus !== "Live" && (
				<p className="mt-3 text-[11px] text-gray-500">
					{report.targetType} status: {report.contentStatus}
				</p>
			)}

			{actionError && (
				<p role="alert" className="mt-3 rounded-md bg-red-50 px-3 py-2 text-xs text-red-600">
					{actionError}
				</p>
			)}

			<hr className="my-4 border-gray-200" />

			<div className="space-y-2">
				{report.postId && (
					<Link
						href={`/admin/notes/${report.postId}`}
						className="block text-xs font-semibold text-[#00A651] hover:underline"
					>
						Open note moderation
					</Link>
				)}
				{report.authorId && (
					<Link
						href={`/profile/${report.authorId}`}
						className="block text-xs font-semibold text-[#00A651] hover:underline"
					>
						View {report.authorName}&apos;s profile
					</Link>
				)}
			</div>
		</aside>
	);

	return (
		<>
			<div className="relative w-full px-6 py-7">

				<div className="mb-5 w-full xl:fixed xl:right-6 xl:top-22 xl:z-10 xl:mb-0 xl:w-56.25">
					{detailsPanel}
				</div>

				<div className="relative left-1/2 w-full max-w-120 -translate-x-[calc(50%+111px)]">

					<button
						type="button"
						onClick={() => router.push("/admin/reports")}
						aria-label="Back to reports"
						className="mb-4 flex h-8 w-8 items-center justify-center hover:opacity-60"
					>
						<Image src="/assets/icons/back.svg" alt="" width={16} height={16} />
					</button>

					{/* Reported user */}
					{isUser && (
						<div className="space-y-4">
							<div className="flex items-center gap-4 rounded-[10px] border border-gray-200 p-5">
								<Image
									src={report.reportedUser?.avatar_url || "/assets/icons/profile.svg"}
									alt=""
									width={56}
									height={56}
									unoptimized={Boolean(report.reportedUser?.avatar_url)}
									className="h-14 w-14 shrink-0 rounded-full object-cover"
								/>
								<div className="min-w-0">
									<p className="text-sm font-semibold text-[#303a36]">
										{report.reportedUser?.name ?? "Deleted user"}
									</p>
									{report.reportedUser && (
										<p className="text-xs text-gray-500">
											@{report.reportedUser.username}
										</p>
									)}
								</div>
							</div>
							<div className="rounded-sm border border-gray-200 bg-[#F7FAF8] px-3 py-2">
								{adminActions}
							</div>
						</div>
					)}

					{/* Reported comment */}
					{report.targetType === "Comment" && (
						<div className="mb-5 ml-12 rounded-md border border-red-200 bg-red-50 p-3">
							<p className="text-[10px] font-semibold uppercase tracking-wide text-red-500">
								Reported comment by {report.authorName}
								{contentRemoved && " (removed)"}
							</p>
							<p className="mt-1 text-xs text-[#303a36]">{report.commentText}</p>
						</div>
					)}

					{/* The note (reported, or the one the comment is on) */}
					{!isUser &&
						(post ? (
							<PostDetails post={post} mode="admin" adminActions={adminActions} />
						) : (
							<div className="space-y-4">
								<div className="rounded-md border border-gray-200 p-6 text-center text-sm text-gray-500">
									{postLoading ? "Loading..." : "The reported note is no longer available."}
								</div>
								<div className="rounded-sm border border-gray-200 bg-[#F7FAF8] px-3 py-2">
									{adminActions}
								</div>
							</div>
						))}
				</div>
			</div>

			{confirmRemove && (
				<AdminModal
					title={
						report.targetType === "Comment"
							? "Remove this comment?"
							: `Remove "${report.contentTitle}"?`
					}
					onClose={() => setConfirmRemove(false)}
					error={actionError}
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
								onClick={handleRemove}
								disabled={busy}
								className={dangerButtonClass}
							>
								{busy ? "Removing..." : "Remove"}
							</button>
						</>
					}
				>
					<p className="text-sm text-gray-600">
						{report.targetType === "Comment"
							? "The comment is removed for everyone and this report is marked resolved."
							: "The note is removed (it can be restored from the Notes page), and its open reports are marked resolved."}
					</p>
				</AdminModal>
			)}
		</>
	);
}
