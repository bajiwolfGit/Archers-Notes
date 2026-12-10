/**
 * File: components/admin/moderation-feed.tsx
 *
 * Description:
 * Displays notes in the moderation feed.
 *
 * Features:
 * - Switches between Flagged, Latest, and Trending tabs.
 * - Flagged: live notes with open reports, and notes under review.
 * - Approves (dismisses open reports), hides/unhides and removes notes.
 */

"use client";

import { useEffect, useState } from "react";

import ModerationNoteCard, {
    type ModerationNote,
} from "./moderation-note-card";

import { useAdmin } from "@/context/admin-context";
import { fetchAdminNotes, setAdminNoteStatus } from "@/lib/admin-api";
import { formatRelativeTime, type AdminNote } from "@/data/admin";

type FeedTab = "Flagged" | "Latest" | "Trending";

function toModerationNote(note: AdminNote, now: number): ModerationNote & {
    createdAt: string;
} {
    let status: ModerationNote["status"];

    switch (note.status) {
        case "Hidden":
            status = "Hidden";
            break;
        case "Removed":
            status = "Removed";
            break;
        case "In Review":
            status = "Under Review";
            break;
        default:
            status = note.openReports > 0 ? "Flagged" : "Approved";
    }

    return {
        id: note.id,
        author: note.author.name,
        course: note.course,
        time: `${formatRelativeTime(note.createdAt, now)} ago`,
        title: note.title,
        content: note.content,
        likes: note.likes,
        comments: note.comments,
        attachments: note.attachments,
        status,
        createdAt: note.createdAt,
    };
}

export default function ModerationFeed() {
    const { now, refreshStats } = useAdmin();

    const [activeTab, setActiveTab] = useState<FeedTab>("Flagged");
    const [notes, setNotes] = useState<AdminNote[]>([]);
    const [loaded, setLoaded] = useState(false);
    const [error, setError] = useState<string | null>(null);

    async function loadNotes() {
        try {
            setNotes(await fetchAdminNotes());
            setError(null);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Could not load notes.");
        } finally {
            setLoaded(true);
        }
    }

    useEffect(() => {
        void loadNotes();
    }, []);

    async function changeStatus(
        id: string,
        status: "Live" | "Hidden" | "Removed",
        closeReports = false
    ) {
        try {
            await setAdminNoteStatus(id, { status, closeReports });
            await loadNotes();
            void refreshStats();
        } catch (err) {
            setError(err instanceof Error ? err.message : "Could not update the note.");
        }
    }

    function handleApprove(id: string) {
        void changeStatus(id, "Live", true);
    }

    function handleHide(id: string) {
        const note = notes.find((item) => item.id === id);
        void changeStatus(id, note?.status === "Hidden" ? "Live" : "Hidden");
    }

    function handleRemove(id: string) {
        const confirmed = window.confirm(
            "Are you sure you want to remove this note?"
        );

        if (!confirmed) return;

        void changeStatus(id, "Removed");
    }

    const visibleNotes = notes
        .map((note) => toModerationNote(note, now))
        .filter((note) => note.status !== "Removed")
        .filter((note) =>
            activeTab === "Flagged"
                ? note.status === "Flagged" || note.status === "Under Review"
                : true
        )
        .sort((a, b) =>
            activeTab === "Trending"
                ? b.likes + b.comments - (a.likes + a.comments)
                : new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        )
        .slice(0, 30);

    return (
        <section>
            {/* Moderation Feed Tabs */}
            <div className="grid grid-cols-3 overflow-hidden rounded-md border border-green-600">
                {(["Flagged", "Latest", "Trending"] as FeedTab[]).map((tab) => (
                    <button
                        key={tab}
                        type="button"
                        onClick={() => setActiveTab(tab)}
                        className={`py-2.5 text-sm font-semibold transition-colors ${
                            activeTab === tab
                                ? "bg-green-600 text-white"
                                : "bg-white text-green-600 hover:bg-green-50"
                        }`}
                    >
                        {tab}
                    </button>
                ))}
            </div>

            {error && (
                <p role="alert" className="mt-4 rounded-md bg-red-50 px-4 py-2 text-xs text-red-600">
                    {error}
                </p>
            )}

            {/* Moderation Notes */}
            <div className="mt-5 space-y-4">
                {!loaded ? (
                    <div className="rounded-md border border-gray-200 p-6 text-center text-sm text-gray-500">
                        Loading notes...
                    </div>
                ) : visibleNotes.length > 0 ? (
                    visibleNotes.map((note) => (
                        <ModerationNoteCard
                            key={note.id}
                            note={note}
                            onApprove={handleApprove}
                            onHide={handleHide}
                            onRemove={handleRemove}
                        />
                    ))
                ) : (
                    <div className="rounded-md border border-gray-200 p-6 text-center text-sm text-gray-500">
                        {activeTab === "Flagged"
                            ? "No flagged notes. Nice."
                            : "No notes available."}
                    </div>
                )}
            </div>
        </section>
    );
}
