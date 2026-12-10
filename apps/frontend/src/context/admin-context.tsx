"use client";

/**
 * File: context/admin-context.tsx
 *
 * Shared data for the admin pages.
 *
 * - Users, reports and the activity log are mock data kept in localStorage
 *   (used by the Users, Reports and Activity Log pages).
 * - Access, stats, colleges and courses come from the backend (used by the
 *   Dashboard, Notes, Courses and History pages).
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
	CURRENT_ADMIN,
	createMockActivityLog,
	createMockReports,
	createMockUsers,
	type ActivityLogEntry,
	type AdminCollege,
	type AdminCourse,
	type AdminReport,
	type AdminStats,
	type AdminUser,
} from "@/data/admin";

import {
	fetchAdminColleges,
	fetchAdminCourses,
	fetchAdminMe,
	fetchAdminStats,
} from "@/lib/admin-api";

const USERS_STORAGE_KEY = "archers-notes-admin-users";
const REPORTS_STORAGE_KEY = "archers-notes-admin-reports";
const ACTIVITY_STORAGE_KEY = "archers-notes-admin-activity";

type AccessState = "checking" | "allowed" | "denied";

interface AdminContextType {
	loaded: boolean;
	now: number;

	// Mock data (Users, Reports, Activity Log pages)
	users: AdminUser[];
	reports: AdminReport[];
	activityLog: ActivityLogEntry[];
	getUser: (id: number) => AdminUser | undefined;
	addUser: (user: Omit<AdminUser, "id">) => AdminUser;
	updateUser: (id: number, updates: Partial<AdminUser>) => void;
	deleteUser: (id: number) => void;
	updateReports: (ids: number[], updates: Partial<AdminReport>) => void;
	logAction: (action: string, target: string, reason?: string) => void;

	// Backend data (Dashboard, Notes, Courses, History pages)
	/** Whether the signed-in user may use the admin pages. */
	access: AccessState;
	/** Message of the last failed backend load, if any. */
	loadError: string | null;
	me: { id: string; name: string } | null;
	stats: AdminStats | null;
	colleges: AdminCollege[];
	courses: AdminCourse[];
	refreshStats: () => Promise<void>;
	refreshCourses: () => Promise<void>;
	setCourses: (courses: AdminCourse[]) => void;
}

const AdminContext = createContext<AdminContextType | undefined>(undefined);

function readStorage<T>(key: string): T | null {
	try {
		const stored = localStorage.getItem(key);

		return stored ? (JSON.parse(stored) as T) : null;
	} catch (error) {
		console.error(`Failed to load ${key}:`, error);
		return null;
	}
}

function writeStorage<T>(key: string, value: T) {
	try {
		localStorage.setItem(key, JSON.stringify(value));
	} catch (error) {
		console.error(`Failed to save ${key}:`, error);
	}
}

export function AdminProvider({ children }: { children: ReactNode }) {
	const [loaded, setLoaded] = useState(false);
	const [now, setNow] = useState(0);

	// Mock data
	const [users, setUsers] = useState<AdminUser[]>([]);
	const [reports, setReports] = useState<AdminReport[]>([]);
	const [activityLog, setActivityLog] = useState<ActivityLogEntry[]>([]);

	// Backend data
	const [access, setAccess] = useState<AccessState>("checking");
	const [loadError, setLoadError] = useState<string | null>(null);
	const [me, setMe] = useState<{ id: string; name: string } | null>(null);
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
			const current = Date.now();

			setNow(current);

			// Mock data, as before
			setUsers(
				readStorage<AdminUser[]>(USERS_STORAGE_KEY) ?? createMockUsers(current)
			);
			setReports(
				readStorage<AdminReport[]>(REPORTS_STORAGE_KEY) ??
					createMockReports(current)
			);
			setActivityLog(
				readStorage<ActivityLogEntry[]>(ACTIVITY_STORAGE_KEY) ??
					createMockActivityLog(current)
			);

			// Backend: admin check first, then the data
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

	useEffect(() => {
		if (loaded) writeStorage(USERS_STORAGE_KEY, users);
	}, [users, loaded]);

	useEffect(() => {
		if (loaded) writeStorage(REPORTS_STORAGE_KEY, reports);
	}, [reports, loaded]);

	useEffect(() => {
		if (loaded) writeStorage(ACTIVITY_STORAGE_KEY, activityLog);
	}, [activityLog, loaded]);

	// ---------- Mock data actions ----------

	function getUser(id: number) {
		return users.find((user) => user.id === id);
	}

	function addUser(user: Omit<AdminUser, "id">): AdminUser {
		const created: AdminUser = {
			...user,
			id: Math.max(0, ...users.map((item) => item.id)) + 1,
		};

		setUsers((previous) => [created, ...previous]);

		return created;
	}

	function updateUser(id: number, updates: Partial<AdminUser>) {
		setUsers((previous) =>
			previous.map((user) => (user.id === id ? { ...user, ...updates } : user))
		);
	}

	function deleteUser(id: number) {
		setUsers((previous) => previous.filter((user) => user.id !== id));
	}

	function updateReports(ids: number[], updates: Partial<AdminReport>) {
		setReports((previous) =>
			previous.map((report) =>
				ids.includes(report.id) ? { ...report, ...updates } : report
			)
		);
	}

	function logAction(action: string, target: string, reason = "") {
		const timestamp = Date.now();

		setActivityLog((previous) => [
			{
				id: timestamp + Math.random(),
				createdAt: new Date(timestamp).toISOString(),
				admin: me?.name ?? CURRENT_ADMIN,
				action,
				target,
				reason,
			},
			...previous,
		]);

		setNow(timestamp);
	}

	// ---------- Backend actions ----------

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

	return (
		<AdminContext.Provider
			value={{
				loaded,
				now,
				users,
				reports,
				activityLog,
				getUser,
				addUser,
				updateUser,
				deleteUser,
				updateReports,
				logAction,
				access,
				loadError,
				me,
				stats,
				colleges,
				courses,
				refreshStats,
				refreshCourses,
				setCourses,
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
