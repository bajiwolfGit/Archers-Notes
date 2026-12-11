/**
 * File: components/home/recent-posts.tsx
 *
 * Description:
 * Displays the Recent Posts panel in the Archer's Notes application.
 * Provides a list of recently viewed posts, allowing users to
 * navigate directly to individual posts.
 *
 * Features:
 * - Displays a list of recent posts with author and course information.
 * - Allows users to navigate to individual posts.
 * - Provides a Clear button for removing all displayed recent posts.
 * - Displays an empty state when no recent posts are available.
 * - Uses a bordered panel to separate recent posts from other content.
 */

"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";

interface RecentPost {
	id: string;
	name: string;
	avatar?: string | null;
	course: string;
	title: string;
}

export default function RecentPosts() {
	const { data: session } = authClient.useSession();
	const currentUserId = session?.user.id ?? null;

	const [recentPosts, setRecentPosts] = useState<RecentPost[]>([]);

	const storageKey = currentUserId
		? `archers-notes:recent-posts:${currentUserId}`
		: null;

	useEffect(() => {
		if (!storageKey) {
			setRecentPosts([]);
			return;
		}

		const loadRecentPosts = () => {
			try {
				const savedPosts = localStorage.getItem(storageKey);
				setRecentPosts(savedPosts ? JSON.parse(savedPosts) : []);
			} catch {
				setRecentPosts([]);
			}
		};

		loadRecentPosts();

		// Listen for updates made by the post tracker.
		window.addEventListener("recent-posts-updated", loadRecentPosts);

		return () => {
			window.removeEventListener("recent-posts-updated", loadRecentPosts);
		};
	}, [storageKey]);

	const clearRecentPosts = () => {
		if (!storageKey) return;

		localStorage.removeItem(storageKey);
		setRecentPosts([]);
	};

	return (
		<aside className="sticky top-24 w-full self-start rounded-sm border border-gray-200 bg-white p-5">
			<div className="mb-5 flex items-center justify-between">
				<h2 className="text-sm font-semibold">
					Recent Posts
				</h2>

				<button
					type="button"
					onClick={clearRecentPosts}
					className="text-sm text-red-500 hover:underline"
				>
					Clear
				</button>
			</div>

			{recentPosts.length === 0 ? (
				<p className="py-5 text-center text-xs text-gray-500">
					No recent posts.
				</p>
			) : (
				<div>
					{recentPosts.map((post) => (
						<div
							key={post.id}
							className="border-b border-gray-200 last:border-b-0"
						>
							<Link
								href={`/posts/${post.id}`}
								className="my-1 block rounded-sm px-2 py-5 transition-colors duration-150 hover:bg-gray-50"
							>
							<div className="flex items-center gap-3">
								<Image
									src={post.avatar || "/assets/icons/profile.svg"}
									alt=""
									width={35}
									height={35}
									className="h-[35px] w-[35px] rounded-full object-cover"
								/>

								<div>
									<h3 className="text-sm font-semibold">
										{post.name}
									</h3>

									<p className="text-xs">
										{post.course}
									</p>
								</div>
							</div>

							<p className="ml-4 mt-3 text-xs font-semibold">
								{post.title}
							</p>
							</Link>
						</div>
					))}
				</div>
			)}
		</aside>
	);
}