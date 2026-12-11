"use client";

import { useEffect } from "react";
import type { Post } from "@/components/home/post-card";
import { authClient } from "@/lib/auth-client";

interface RecentPostTrackerProps {
	post: Post;
}

export default function RecentPostTracker({
	post,
}: RecentPostTrackerProps) {
	const { data: session } = authClient.useSession();
	const currentUserId = session?.user.id ?? null;

	useEffect(() => {
		if (!currentUserId) return;

		const storageKey = `archers-notes:recent-posts:${currentUserId}`;

		const recentPost = {
			id: String(post.id),
			name: post.name,
			avatar: post.avatar ?? null,
			course: post.course,
			title: post.title,
		};

		try {
			const savedPosts = localStorage.getItem(storageKey);
			const parsedPosts = savedPosts
				? JSON.parse(savedPosts)
				: [];

			const previousPosts = Array.isArray(parsedPosts)
				? parsedPosts
				: [];

			// Move the viewed post to the top and remove duplicates.
			const updatedPosts = [
				recentPost,
				...previousPosts.filter(
					(item) => String(item.id) !== recentPost.id
				),
			].slice(0, 5);

			localStorage.setItem(
				storageKey,
				JSON.stringify(updatedPosts)
			);

			// Notify the Recent Posts panel in the current tab.
			window.dispatchEvent(new Event("recent-posts-updated"));
		} catch (error) {
			console.error("Failed to save recent posts:", error);
		}
	}, [currentUserId, post]);

	return null;
}
