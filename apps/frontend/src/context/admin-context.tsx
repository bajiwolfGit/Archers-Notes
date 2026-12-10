"use client";

/**
 * File: context/admin-context.tsx
 *
 * Shared data for the admin pages, loaded from the backend: the signed-in
 * admin, dashboard stats, colleges and courses.
 */

import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useState,
	type ReactNode,
} from "react";

import {
	fetchAdminColleges,
	fetchAdminCourses,
	fetchAdminMe,
	fetchAdminStats,
} from "@/lib/admin-api";

import type { AdminCollege, AdminCourse, AdminStats } from "@/data/admin";

type AccessState = "checking" | "allowed" | "denied";

interface AdminContextType {
	/** Whether the signed-in user may use the admin pages. */
	access: AccessState;
	/** True once the first load finished. */
	loaded: boolean;
	/** Message of the last failed load, if any. */
	loadError: string | null;
	me: { id: string; name: string } | null;
	now: number;

	stats: AdminStats | null;
	colleges: AdminCollege[];
	courses: AdminCourse[];

	refreshStats: () => Promise<void>;
	refreshCourses: () => Promise<void>;
	setCourses: (courses: AdminCourse[]) => void;

	// Kept for the quiz pages, which are not connected to a backend yet.
	users: { id: string; name: string }[];
	logAction: (action: string, target: string, reason?: string) => void;
}

const AdminContext = createContext<AdminContextType | undefined>(undefined);

export function AdminProvider({ children }: { children: ReactNode }) {
	const [access, setAccess] = useState<AccessState>("checking");
	const [loaded, setLoaded] = useState(false);
	const [loadError, setLoadError] = useState<string | null>(null);
	const [me, setMe] = useState<{ id: string; name: string } | null>(null);
	const [now, setNow] = useState(0);

	const [stats, setStats] = useState<AdminStats | null>(null);
	const [colleges, setColleges] = useState<AdminCollege[]>([]);
	const [courses, setCoursesState] = useState<AdminCourse[]>([]);

	const refreshStats = useCallback(async () => {
		setStats(await fetchAdminStats());
		setNow(Date.now());
	}, []);

	const refreshCourses = useCallback(async () => {
		setCoursesState(await fetchAdminCourses());
	}, []);

	useEffect(() => {
		let cancelled = false;

		async function load() {
			setNow(Date.now());

			try {
				const admin = await fetchAdminMe();
				if (cancelled) return;
				setMe(admin);
				setAccess("allowed");
			} catch {
				if (!cancelled) setAccess("denied");
				return;
			}

			const results = await Promise.allSettled([
				refreshStats(),
				refreshCourses(),
				fetchAdminColleges().then(setColleges),
			]);

			if (cancelled) return;

			const failed = results.find(
				(result): result is PromiseRejectedResult => result.status === "rejected"
			);

			setLoadError(
				failed
					? failed.reason instanceof Error
						? failed.reason.message
						: "Some admin data could not be loaded."
					: null
			);
			setLoaded(true);
		}

		void load();

		const interval = window.setInterval(() => setNow(Date.now()), 60000);

		return () => {
			cancelled = true;
			window.clearInterval(interval);
		};
	}, [refreshStats, refreshCourses]);

	// Stats include the pending course count, so keep them in step.
	const setCourses = useCallback(
		(next: AdminCourse[]) => {
			setCoursesState(next);
			refreshStats().catch((error) =>
				console.error("Failed to reload stats:", error)
			);
		},
		[refreshStats]
	);

	const logAction = useCallback(() => {
		// Quizzes have no backend yet, so their actions are not recorded.
	}, []);

	return (
		<AdminContext.Provider
			value={{
				access,
				loaded,
				loadError,
				me,
				now,
				stats,
				colleges,
				courses,
				refreshStats,
				refreshCourses,
				setCourses,
				users: [],
				logAction,
			}}
		>
			{children}
		</AdminContext.Provider>
	);
}

export function useAdmin() {
	const context = useContext(AdminContext);

	if (!context) {
		throw new Error("useAdmin must be used within an AdminProvider");
	}

	return context;
}
