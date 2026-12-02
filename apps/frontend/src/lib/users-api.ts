/**
 * Description:
 * Handles requests to the backend's users endpoints.
 */

import { API_URL } from "@/lib/posts-api";

export interface ApiUser {
    id: string;
    name: string;
    username: string;
    avatar_url: string | null;
}

/**
 * Searches registered users by name or username.
 */
export async function searchUsers(query: string): Promise<ApiUser[]> {
    const searchTerm = query.trim();

    if (!searchTerm) {
        return [];
    }

    const response = await fetch(
        `${API_URL}/users/search?q=${encodeURIComponent(searchTerm)}`,
        {
            credentials: "include",
        }
    );

    if (!response.ok) {
        throw new Error("Failed to search users.");
    }

    return response.json() as Promise<ApiUser[]>;
}
