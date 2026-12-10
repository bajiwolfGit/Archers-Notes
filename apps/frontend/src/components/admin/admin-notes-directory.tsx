/**
 * File: components/admin/admin-notes-directory.tsx
 *
 * Description:
 * Displays a searchable and filterable directory of notes
 * for administrators.
 *
 * Features:
 * - Search notes by title or author.
 * - Filter notes by course and moderation status.
 * - Sort notes by date or likes.
 * - Open individual notes for moderation.
 * - Hide, restore, and remove notes; "New Note" to post one.
 */

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";



import RemoveNoteModal, {
    type RemovalDetails,
} from "@/components/admin/remove-note-modal";

import { useAdmin } from "@/context/admin-context";
import { fetchAdminNotes, setAdminNoteStatus } from "@/lib/admin-api";
import { formatRelativeTime, type AdminNote } from "@/data/admin";

type NoteStatus =
    | "Flagged"
    | "Live"
    | "In Review"
    | "Hidden"
    | "Removed"
    | "Draft";

type SortOption = "Latest" | "Oldest" | "Most Liked";

interface DirectoryNote {
    id: string;
    title: string;
    author: string;
    authorId: string;
    course: string;
    createdAt: string;
    likes: number;
    comments: number;
    openReports: number;
    status: NoteStatus;
}

/** Live notes with open reports are listed as "Flagged". */
function toDirectoryNote(note: AdminNote): DirectoryNote {
    return {
        id: note.id,
        title: note.title,
        author: note.author.name,
        authorId: note.author.id,
        course: note.course,
        createdAt: note.createdAt,
        likes: note.likes,
        comments: note.comments,
        openReports: note.openReports,
        status:
            note.status === "Live" && note.openReports > 0
                ? "Flagged"
                : note.status,
    };
}

const statusStyles: Record<NoteStatus, string> = {
    Flagged: "bg-red-100 text-red-600",
    Live: "bg-green-100 text-green-700",
    "In Review": "bg-amber-100 text-amber-700",
    Hidden: "bg-gray-200 text-gray-700",
    Removed: "bg-red-200 text-red-700",
    Draft: "bg-gray-100 text-gray-500",
};


/**
 * Reusable filter dropdown.
 * Uses consistent chevron styling and highlights selected options.
 */

interface FilterDropdownProps {
    label: string;
    value: string;
    options: {
        value: string;
        label: string;
    }[];
    onChange: (value: string) => void;
}

function FilterDropdown({
    label,
    value,
    options,
    onChange,
}: FilterDropdownProps) {
    const [isOpen, setIsOpen] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (
                dropdownRef.current &&
                !dropdownRef.current.contains(event.target as Node)
            ) {
                setIsOpen(false);
            }
        }

        document.addEventListener("mousedown", handleClickOutside);

        return () => {
            document.removeEventListener(
                "mousedown",
                handleClickOutside
            );
        };
    }, []);

    const selectedOption = options.find(
        (option) => option.value === value
    );

    return (
        <div ref={dropdownRef} className="relative shrink-0">
            {/* Dropdown Trigger */}
            <button
                type="button"
                aria-label={label}
                aria-haspopup="listbox"
                aria-expanded={isOpen}
                onClick={() => setIsOpen((previous) => !previous)}
                className="flex min-w-[120px] items-center justify-between gap-4 rounded-full bg-gray-100 px-4 py-2 text-xs font-semibold text-[#303a36] transition-colors hover:bg-gray-200 focus:outline-none focus:ring-1 focus:ring-[#00A651]"
            >
                <span className="whitespace-nowrap">
                    {label}: {selectedOption?.label}
                </span>

                {/* Chevron */}
                <svg
                    className={`h-4 w-4 shrink-0 text-gray-500 transition-transform duration-200 ${
                        isOpen ? "rotate-180" : ""
                    }`}
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                >
                    <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="m6 9 6 6 6-6"
                    />
                </svg>
            </button>

            {/* Dropdown Menu */}
            {isOpen && (
                <div
                    role="listbox"
                    aria-label={label}
                    className="absolute left-0 top-full z-30 mt-2 min-w-full overflow-hidden rounded-lg border border-gray-200 bg-white p-1.5 shadow-lg"
                >
                    {options.map((option) => (
                        <button
                            key={option.value}
                            type="button"
                            role="option"
                            aria-selected={value === option.value}
                            onClick={() => {
                                onChange(option.value);
                                setIsOpen(false);
                            }}
                            className={`flex w-full items-center justify-between gap-3 rounded-md px-3 py-2.5 text-left transition-colors ${
                                value === option.value
                                    ? "bg-green-50"
                                    : "hover:bg-gray-50"
                            }`}
                        >
                            <span className="whitespace-nowrap text-xs font-medium text-[#303a36]">
                                {option.label}
                            </span>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}


export default function AdminNotesDirectory() {
    const { now, refreshStats } = useAdmin();

    const [notes, setNotes] = useState<DirectoryNote[]>([]);
    const [loaded, setLoaded] = useState(false);
    const [error, setError] = useState<string | null>(null);

    async function loadNotes() {
        try {
            setNotes((await fetchAdminNotes()).map(toDirectoryNote));
            setError(null);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Could not load notes.");
        } finally {
            setLoaded(true);
        }
    }

    useEffect(() => {
        void loadNotes();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const [search, setSearch] = useState("");
    const [course, setCourse] = useState("All");
    // /admin/notes?status=Flagged opens the flagged notes
    const [status, setStatus] = useState(() =>
        typeof window !== "undefined" &&
        new URLSearchParams(window.location.search).get("status") === "Flagged"
            ? "Flagged"
            : "All"
    );
    const [sort, setSort] = useState<SortOption>("Latest");

    const courses = useMemo(
        () => [
            "All",
            ...Array.from(
                new Set(notes.map((note) => note.course))
            ).sort(),
        ],
        [notes]
    );

    const filteredNotes = useMemo(() => {
        const query = search.trim().toLowerCase();

        return notes
            .filter((note) => {
                const matchesSearch =
                    note.title.toLowerCase().includes(query) ||
                    note.author.toLowerCase().includes(query);

                const matchesCourse =
                    course === "All" || note.course === course;

                const matchesStatus =
                    status === "All" || note.status === status;

                return (
                    matchesSearch &&
                    matchesCourse &&
                    matchesStatus
                );
            })
            .sort((a, b) => {
                if (sort === "Most Liked") {
                    return b.likes - a.likes;
                }

                const aDate = new Date(a.createdAt).getTime();
                const bDate = new Date(b.createdAt).getTime();

                return sort === "Latest"
                    ? bDate - aDate
                    : aDate - bDate;
            });
    }, [notes, search, course, status, sort]);

    

    const [noteToRemove, setNoteToRemove] = useState<DirectoryNote | null>(null);

    async function changeStatus(
        noteId: string,
        status: "Live" | "Hidden" | "Removed",
        options: { closeReports?: boolean } = {}
    ) {
        await setAdminNoteStatus(noteId, { status, ...options });
        await loadNotes();
        void refreshStats();
    }

    function quickChange(noteId: string, status: "Live" | "Hidden") {
        changeStatus(noteId, status).catch((err: unknown) =>
            setError(err instanceof Error ? err.message : "Could not update the note.")
        );
    }

    async function handleConfirmRemove(details: RemovalDetails) {
        if (!noteToRemove) return;

        await changeStatus(
            noteToRemove.id,
            details.mode === "hide" ? "Hidden" : "Removed",
            { closeReports: details.closeReports }
        );
    }

    function handleRemove(note: DirectoryNote) {
        setNoteToRemove(note);
    }

    

    return (
        <>
            <div className="w-full px-6 py-6">
                {/* Page Title */}
                <div className="mb-5 flex items-center justify-between gap-4">
                    <h1 className="text-2xl font-semibold text-[#303a36]">
                        Notes
                    </h1>

                    <Link
                        href="/admin/notes/new"
                        className="rounded-full bg-[#00A651] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#008F45]"
                    >
                        New Note
                    </Link>
                </div>

                {error && (
                    <p role="alert" className="mb-4 rounded-md bg-red-50 px-4 py-2 text-xs text-red-600">
                        {error}
                    </p>
                )}

                {/* Search and Filters */}
                <div className="mb-7 flex flex-wrap items-center gap-2">
                    <div className="min-w-[220px] flex-1 rounded-lg border border-gray-200 bg-white px-3 py-2">
                        <label
                            htmlFor="notes-search"
                            className="block text-[10px] font-medium text-[#00A651]"
                        >
                            Search
                        </label>

                        <input
                            id="notes-search"
                            type="text"
                            value={search}
                            onChange={(event) =>
                                setSearch(event.target.value)
                            }
                            placeholder="Title or author"
                            className="w-full bg-transparent text-xs text-[#303a36] outline-none placeholder:text-gray-400"
                        />
                    </div>

                    {/* Course Filter */}
                    <FilterDropdown
                        label="Course"
                        value={course}
                        onChange={setCourse}
                        options={courses.map((item) => ({
                            value: item,
                            label: item,
                        }))}
                    />

                    {/* Status Filter */}
                    <FilterDropdown
                        label="Status"
                        value={status}
                        onChange={setStatus}
                        options={[
                            { value: "All", label: "All" },
                            { value: "Flagged", label: "Flagged" },
                            { value: "Live", label: "Live" },
                            { value: "In Review", label: "In Review" },
                            { value: "Hidden", label: "Hidden" },
                            { value: "Removed", label: "Removed" },
                        ]}
                    />

                    {/* Sort Filter */}
                    <FilterDropdown
                        label="Sort"
                        value={sort}
                        onChange={(value) => setSort(value as SortOption)}
                        options={[
                            { value: "Latest", label: "Latest" },
                            { value: "Oldest", label: "Oldest" },
                            { value: "Most Liked", label: "Most Liked" },
                        ]}
                    />
                </div>

                {/* Notes Table */}
                <div className="w-full overflow-x-auto">
                    <table className="w-full border-collapse text-left">
                        <thead>
                            <tr className="border-b border-gray-200 text-xs font-semibold text-[#303a36]">
                                <th className="px-2 py-4">Title</th>
                                <th className="px-2 py-4">Author</th>
                                <th className="px-2 py-4">Course</th>
                                <th className="px-2 py-4">Posted</th>
                                <th className="px-2 py-4">Likes</th>
                                <th className="px-2 py-4">Status</th>
                                <th className="px-2 py-4 text-right">
                                    Actions
                                </th>
                            </tr>
                        </thead>

                        <tbody>
                            {filteredNotes.map((note) => (
                                <tr
                                    key={note.id}
                                    className="border-b border-gray-100 text-xs text-[#303a36] transition-colors hover:bg-gray-50"
                                >
                                    <td className="px-2 py-4">
                                        <Link
                                            href={`/admin/notes/${note.id}`}
                                            className="font-semibold hover:text-[#00A651]"
                                        >
                                            {note.title}
                                        </Link>
                                    </td>

                                    <td className="px-2 py-4">
                                        {note.author}
                                    </td>

                                    <td className="px-2 py-4">
                                        {note.course}
                                    </td>

                                    <td className="whitespace-nowrap px-2 py-4">
                                        {formatRelativeTime(note.createdAt, now)}
                                    </td>

                                    <td className="px-2 py-4">
                                        {note.likes}
                                    </td>

                                    <td className="px-2 py-4">
                                        <span
                                            className={`inline-flex min-w-[70px] justify-center rounded-full px-3 py-1 text-[10px] font-semibold ${statusStyles[note.status]}`}
                                        >
                                            {note.status}
                                        </span>
                                    </td>

                                    <td className="px-2 py-4">
                                        <div className="flex items-center justify-end gap-2">
                                            <Link
                                                href={`/admin/notes/${note.id}`}
                                                className="rounded-md border border-gray-200 px-2 py-1.5 hover:bg-gray-100"
                                            >
                                                Open
                                            </Link>

                                            {note.status === "Hidden" || note.status === "Removed" ? (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        quickChange(note.id, "Live")
                                                    }
                                                    className="rounded-md border border-green-200 px-2 py-1.5 text-green-700 hover:bg-green-50"
                                                >
                                                    Restore
                                                </button>
                                            ) : (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        quickChange(note.id, "Hidden")
                                                    }
                                                    className="rounded-md border border-gray-200 px-2 py-1.5 hover:bg-gray-100 disabled:opacity-40"
                                                >
                                                    Hide
                                                </button>
                                            )}

                                            <button
                                                type="button"
                                                onClick={() =>
                                                    handleRemove(note)
                                                }
                                                disabled={note.status === "Removed"}
                                                className="rounded-md border border-red-200 px-2 py-1.5 text-red-500 hover:bg-red-50 disabled:opacity-40"
                                            >
                                                Remove
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>

                    {loaded && filteredNotes.length === 0 && (
                        <div className="py-12 text-center text-sm text-gray-500">
                            No notes match your search or filters.
                        </div>
                    )}
                </div>

                <p className="mt-4 text-xs text-gray-400">
                    {loaded ? `${filteredNotes.length} notes found` : "Loading notes..."}
                </p>
            </div>

            

            {/* Remove Note Modal */}
            {noteToRemove && (
                <RemoveNoteModal
                    isOpen={true}
                    onClose={() => setNoteToRemove(null)}
                    onConfirm={handleConfirmRemove}
                    noteTitle={noteToRemove.title}
                    authorName={noteToRemove.author}
                    likes={noteToRemove.likes}
                    comments={noteToRemove.comments}
                />
            )}
        </>
    );
}