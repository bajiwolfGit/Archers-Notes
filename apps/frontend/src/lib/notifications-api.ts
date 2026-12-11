import { request } from "@/lib/posts-api";

export interface ApiNotification {
    notification_id: string;
    type: "comment" | "reply" | "upvote" | "follow";
    post_id: string | null;
    comment_id: string | null;
    is_read: boolean;
    created_at: string;
    actor: {
        id: string;
        name: string;
        username: string;
        avatar_url: string | null;
    } | null;
    post_title: string | null;
}

export interface NotificationPage {
    items: ApiNotification[];
    next_cursor: string | null;
}

export function fetchNotifications(cursor?: string): Promise<NotificationPage> {
    const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";

    return request<NotificationPage>(`/notifications${query}`, {
        cache: "no-store",
    });
}

export function fetchUnreadCount(): Promise<{ count: number }> {
    return request<{ count: number }>("/notifications/unread-count", {
        cache: "no-store",
    });
}

export function markNotificationRead(id: string): Promise<void> {
    return request<void>(`/notifications/${encodeURIComponent(id)}/read`, {
        method: "PATCH",
    });
}

export function markAllNotificationsRead(): Promise<{ updated: number }> {
    return request<{ updated: number }>("/notifications/read-all", {
        method: "PATCH",
    });
}
