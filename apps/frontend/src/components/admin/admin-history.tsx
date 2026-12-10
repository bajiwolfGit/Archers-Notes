/**
 * File: components/admin/admin-history.tsx
 *
 * Description:
 * History tab: who made which post and when, newest activity first.
 * Drafts are private and not listed.
 */

"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

import AdminFilterDropdown, { toOptions } from "./admin-filter-dropdown";

import { fetchAdminHistory } from "@/lib/admin-api";
import { downloadCsv, type HistoryEntry } from "@/data/admin";

function formatDateTime(iso: string) {
	return new Date(iso).toLocaleString("en-US", {
		month: "short",
		day: "numeric",
		year: "numeric",
		hour: "numeric",
		minute: "2-digit",
	});
}

const statusStyles: Record<string, string> = {
	Live: "bg-green-100 text-green-700",
	Hidden: "bg-gray-200 text-gray-700",
	Removed: "bg-red-200 text-red-700",
	"In Review": "bg-amber-100 text-amber-700",
};

export default function AdminHistory() {
	const [entries, setEntries] = useState<HistoryEntry[]>([]);
	const [loaded, setLoaded] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const [search, setSearch] = useState("");
	const [course, setCourse] = useState("All");
	const [status, setStatus] = useState("All");

	useEffect(() => {
		let cancelled = false;

		fetchAdminHistory()
			.then((rows) => !cancelled && setEntries(rows))
			.catch(
				(err: unknown) =>
					!cancelled &&
					setError(err instanceof Error ? err.message : "Could not load history.")
			)
			.finally(() => !cancelled && setLoaded(true));

		return () => {
			cancelled = true;
		};
	}, []);

	const courses = useMemo(
		() => Array.from(new Set(entries.map((entry) => entry.course))).sort(),
		[entries]
	);

	const filtered = useMemo(() => {
		const query = search.trim().toLowerCase();

		return entries.filter(
			(entry) =>
				[entry.title, entry.author.name, entry.author.username]
					.join(" ")
					.toLowerCase()
					.includes(query) &&
				(course === "All" || entry.course === course) &&
				(status === "All" || entry.status === status)
		);
	}, [entries, search, course, status]);

	function handleExport() {
		downloadCsv(
			"note-history.csv",
			["Note", "Author", "Username", "Course", "Posted", "Last edited", "Status"],
			filtered.map((entry) => [
				entry.title,
				entry.author.name,
				entry.author.username,
				entry.course,
				entry.createdAt,
				entry.edited ? entry.updatedAt : "",
				entry.status,
			])
		);
	}

	return (
		<div className="w-full px-6 py-6">
			<div className="mb-5 flex items-center justify-between gap-4">
				<div>
					<h1 className="text-2xl font-semibold text-[#303a36]">History</h1>
					<p className="mt-1 text-xs text-gray-500">
						Who posted which note and when.
					</p>
				</div>

				<button
					type="button"
					onClick={handleExport}
					disabled={filtered.length === 0}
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

			<div className="mb-7 flex flex-wrap items-center gap-2">
				<div className="min-w-[220px] flex-1 rounded-lg border border-gray-200 bg-white px-3 py-2">
					<label
						htmlFor="history-search"
						className="block text-[10px] font-medium text-[#00A651]"
					>
						Search
					</label>
					<input
						id="history-search"
						type="text"
						value={search}
						onChange={(event) => setSearch(event.target.value)}
						placeholder="Note title or author"
						className="w-full bg-transparent text-xs text-[#303a36] outline-none placeholder:text-gray-400"
					/>
				</div>

				<AdminFilterDropdown
					label="Course"
					value={course}
					onChange={setCourse}
					options={toOptions(courses)}
				/>
				<AdminFilterDropdown
					label="Status"
					value={status}
					onChange={setStatus}
					options={toOptions(["Live", "Hidden", "Removed"])}
				/>
			</div>

			<div className="w-full overflow-x-auto">
				<table className="w-full border-collapse text-left">
					<thead>
						<tr className="border-b border-gray-200 text-xs font-semibold text-[#303a36]">
							<th className="px-2 py-4">Note</th>
							<th className="px-2 py-4">Author</th>
							<th className="px-2 py-4">Course</th>
							<th className="px-2 py-4">Posted</th>
							<th className="px-2 py-4">Last edited</th>
							<th className="px-2 py-4">Status</th>
						</tr>
					</thead>

					<tbody>
						{filtered.map((entry) => (
							<tr
								key={entry.id}
								className="border-b border-gray-100 text-xs text-[#303a36] hover:bg-gray-50"
							>
								<td className="max-w-[260px] px-2 py-4">
									<Link
										href={`/admin/notes/${entry.id}`}
										className="font-semibold hover:text-[#00A651]"
									>
										{entry.title}
									</Link>
								</td>
								<td className="px-2 py-4">
									<span className="font-semibold">{entry.author.name}</span>
									<span className="block text-[11px] text-gray-400">
										@{entry.author.username}
									</span>
								</td>
								<td className="px-2 py-4">{entry.course}</td>
								<td className="whitespace-nowrap px-2 py-4">
									{formatDateTime(entry.createdAt)}
								</td>
								<td className="whitespace-nowrap px-2 py-4 text-gray-500">
									{entry.edited ? formatDateTime(entry.updatedAt) : "—"}
								</td>
								<td className="px-2 py-4">
									<span
										className={`inline-flex min-w-[64px] justify-center rounded-full px-3 py-1 text-[10px] font-semibold ${
											statusStyles[entry.status] ?? "bg-gray-100 text-gray-600"
										}`}
									>
										{entry.status}
									</span>
								</td>
							</tr>
						))}
					</tbody>
				</table>

				{loaded && filtered.length === 0 && (
					<div className="py-12 text-center text-sm text-gray-500">
						No notes match your search or filters.
					</div>
				)}
			</div>

			<p className="mt-4 text-xs text-gray-400">
				{loaded ? `${filtered.length} notes` : "Loading history..."}
			</p>
		</div>
	);
}
