
"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";

import {
    fetchNotifications,
    fetchUnreadCount,
    markAllNotificationsRead,
    markNotificationRead,
    type ApiNotification,
} from "@/lib/notifications-api";
import { formatRelativeTime } from "@/lib/posts-api";

const REFRESH_MS = 60_000;

function toMessage(notification: ApiNotification) {
    const name = notification.actor?.name ?? "Someone";
    const title = notification.post_title
        ? ` “${notification.post_title}”`
        : " a note";

    switch (notification.type) {
        case "comment":
            return `${name} commented on${title}.`;
        case "reply":
            return `${name} replied to your comment on${title}.`;
        case "upvote":
            return notification.comment_id
                ? `${name} liked your comment on${title}.`
                : `${name} liked your note${title === " a note" ? "" : title}.`;
        case "follow":
            return `${name} started following you.`;
    }
}

function toHref(notification: ApiNotification) {
    if (notification.post_id) return `/posts/${notification.post_id}`;
    if (notification.actor) return `/profile/${notification.actor.id}`;
    return null;
}

export default function NotificationsPopup() {
    const [isOpen, setIsOpen] = useState(false);
    const [notifications, setNotifications] = useState<ApiNotification[]>([]);
    const [nextCursor, setNextCursor] = useState<string | null>(null);
    const [unreadCount, setUnreadCount] = useState(0);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState("");
    const router = useRouter();

    const containerRef = useRef<HTMLDivElement>(null);

    // Close when clicking outside the popup.
    useEffect(() => {
        function handleOutsideClick(event: MouseEvent) {
            if (
                containerRef.current &&
                !containerRef.current.contains(
                    event.target as Node
                )
            ) {
                setIsOpen(false);
            }
        }

        document.addEventListener(
            "mousedown",
            handleOutsideClick
        );

        return () => {
            document.removeEventListener(
                "mousedown",
                handleOutsideClick
            );
        };
    }, []);

    useEffect(() => {
        function refreshCount() {
            fetchUnreadCount()
                .then(({ count }) => setUnreadCount(count))
                .catch(() => {});
        }

        refreshCount();
        const timer = window.setInterval(refreshCount, REFRESH_MS);

        return () => window.clearInterval(timer);
    }, []);

    async function load(cursor?: string) {
        setIsLoading(true);
        setError("");

        try {
            const [page, { count }] = await Promise.all([
                fetchNotifications(cursor),
                fetchUnreadCount(),
            ]);

            setNotifications((previous) =>
                cursor ? [...previous, ...page.items] : page.items
            );
            setNextCursor(page.next_cursor);
            setUnreadCount(count);
        } catch {
            setError("Couldn’t load notifications. Close this and try again.");
        } finally {
            setIsLoading(false);
        }
    }

    function togglePopup() {
        if (!isOpen) load();
        setIsOpen(!isOpen);
    }

    async function openNotification(notification: ApiNotification) {
        const href = toHref(notification);
        setIsOpen(false);

        if (!notification.is_read) {
            setUnreadCount((count) => Math.max(0, count - 1));
            setNotifications((previous) =>
                previous.map((item) =>
                    item.notification_id === notification.notification_id
                        ? { ...item, is_read: true }
                        : item
                )
            );
            markNotificationRead(notification.notification_id).catch(() => {});
        }

        if (href) router.push(href);
    }

    async function markAllAsRead() {
        try {
            await markAllNotificationsRead();
            setNotifications((previous) =>
                previous.map((item) => ({ ...item, is_read: true }))
            );
            setUnreadCount(0);
        } catch {
            setError("Couldn’t mark them as read. Try again.");
        }
    }

    return (
        <div ref={containerRef} className="relative">
            {/* Notification Button */}
            <button
                type="button"
                aria-label="Notifications"
                aria-expanded={isOpen}
                aria-controls="notifications-panel"
                onClick={togglePopup}
                className="relative flex h-9 w-9 items-center justify-center"
            >
                <Image
                    src="/assets/icons/notification.svg"
                    alt=""
                    width={20}
                    height={20}
                    className="h-5 w-5 object-contain"
                />

                {/* Unread Indicator */}
                {unreadCount > 0 && (
                    <span className="absolute right-0 top-0 h-2 w-2 rounded-full bg-[#00A651]" />
                )}
            </button>

            {/* Notification Popup */}
            {isOpen && (
                <div
                    id="notifications-panel"
                    className="absolute right-0 top-full z-50 mt-3 w-85 rounded-lg border border-gray-200 bg-white shadow-lg"
                >
                    {/* Header */}
                    <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
                        <h2 className="text-sm font-semibold text-[#343B36]">
                            Notifications
                        </h2>

                        {unreadCount > 0 && (
                            <span className="rounded-full bg-green-50 px-2 py-1 text-xs font-medium text-[#00A651]">
                                {unreadCount} new
                            </span>
                        )}
                    </div>

                    {/* Notification List */}
                    <div className="max-h-87.5 overflow-y-auto">
                        {error && (
                            <p className="px-5 py-3 text-sm text-red-600">
                                {error}
                            </p>
                        )}

                        {notifications.length === 0 && !error ? (
                            <div className="px-5 py-10 text-center text-sm text-gray-500">
                                {isLoading
                                    ? "Loading…"
                                    : "No notifications yet."}
                            </div>
                        ) : (
                            notifications.map((notification) => (
                                <button
                                    type="button"
                                    key={notification.notification_id}
                                    onClick={() =>
                                        openNotification(notification)
                                    }
                                    className="flex w-full items-start gap-3 border-b border-gray-100 px-5 py-4 text-left last:border-b-0 hover:bg-gray-50"
                                >
                                    {/* Unread Dot */}
                                    <span
                                        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                                            notification.is_read
                                                ? "bg-transparent"
                                                : "bg-[#00A651]"
                                        }`}
                                    />

                                    <span className="flex-1">
                                        <span className="block text-sm text-[#343B36]">
                                            {toMessage(notification)}
                                        </span>

                                        <span className="mt-1 block text-xs text-gray-400">
                                            {formatRelativeTime(
                                                notification.created_at
                                            )}
                                        </span>
                                    </span>
                                </button>
                            ))
                        )}

                        {nextCursor && (
                            <button
                                type="button"
                                onClick={() => load(nextCursor)}
                                disabled={isLoading}
                                className="w-full px-5 py-3 text-xs font-semibold text-gray-500 hover:underline disabled:opacity-50"
                            >
                                Show more
                            </button>
                        )}
                    </div>

                    {/* Footer */}
                    {notifications.length > 0 && (
                        <div className="border-t border-gray-200 px-5 py-3">
                            <button
                                type="button"
                                onClick={markAllAsRead}
                                disabled={unreadCount === 0}
                                className="w-full text-center text-xs font-semibold text-[#00A651] hover:underline disabled:cursor-default disabled:opacity-50"
                            >
                                Mark all as read
                            </button>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
