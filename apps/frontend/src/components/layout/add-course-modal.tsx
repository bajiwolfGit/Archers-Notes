
/**
 * File: components/layout/add-course-modal.tsx
 *
 * Description:
 * Form for asking the admins to add a course that is not in Archer's Notes
 * yet. The course is saved unverified ("Pending" on the admin Courses page).
 * Once an admin verifies it, it shows up in search and can be saved.
 */

"use client";

import { useEffect, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";

import {
    fetchColleges,
    requestCourse,
    type College,
} from "@/lib/courses-api";

interface AddCourseModalProps {
    onClose: () => void;
}

export default function AddCourseModal({ onClose }: AddCourseModalProps) {
    const [courseCode, setCourseCode] = useState("");
    const [courseName, setCourseName] = useState("");
    const [collegeId, setCollegeId] = useState("");
    const [colleges, setColleges] = useState<College[]>([]);
    const [error, setError] = useState("");
    const [mounted, setMounted] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Code of the course that was sent for review; shows the confirmation
    const [requestedCode, setRequestedCode] = useState<string | null>(null);

    // Load the colleges for the College dropdown
    useEffect(() => {
        let isCurrent = true;

        fetchColleges()
            .then((list) => {
                if (isCurrent) setColleges(list);
            })
            .catch((loadError) => {
                console.error("Failed to load colleges:", loadError);
                if (isCurrent) setError("Colleges could not be loaded.");
            });

        return () => {
            isCurrent = false;
        };
    }, []);

    useEffect(() => {
        setMounted(true);

        const handleEscape = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                onClose();
            }
        };

        document.addEventListener("keydown", handleEscape);

        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";

        return () => {
            document.removeEventListener("keydown", handleEscape);
            document.body.style.overflow = previousOverflow;
        };
    }, [onClose]);

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (isSubmitting) return;

        const code = courseCode.trim().toUpperCase();
        const name = courseName.trim();

        if (!code || !name || !collegeId) {
            setError("Please fill in all fields.");
            return;
        }

        setIsSubmitting(true);

        try {
            const course = await requestCourse({
                code,
                name,
                college_id: Number(collegeId),
            });

            setRequestedCode(course.code);
        } catch (requestError) {
            // e.g. "This course already exists. Search for it to save it..."
            setError(
                requestError instanceof Error
                    ? requestError.message
                    : "The course could not be sent."
            );
        } finally {
            setIsSubmitting(false);
        }
    }

    if (!mounted) return null;

    return createPortal(
        <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/40 px-4"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) {
                    onClose();
                }
            }}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="add-course-title"
                className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl"
            >
                {/* Modal Header */}
                <div className="mb-6 flex items-center justify-between">
                    <h2
                        id="add-course-title"
                        className="text-lg font-semibold text-[#343B36]"
                    >
                        Add a Course
                    </h2>

                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close modal"
                        className="text-xl text-gray-500 hover:text-gray-800"
                    >
                        &times;
                    </button>
                </div>

                {requestedCode !== null ? (

                    /* Confirmation after the course was sent for review */
                    <div className="space-y-5">
                        <p role="status" className="text-sm text-gray-700">
                            {requestedCode} was sent to the admins for review.
                            Once it is verified, you can find it in search and
                            save it to your courses.
                        </p>

                        <div className="flex justify-end pt-3">
                            <button
                                type="button"
                                onClick={onClose}
                                className="rounded-md bg-green-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-green-700"
                            >
                                Close
                            </button>
                        </div>
                    </div>

                ) : (

                /* Course Form */
                <form onSubmit={handleSubmit} className="space-y-5">
                    <div>
                        <label
                            htmlFor="course-code"
                            className="mb-2 block text-sm font-medium text-gray-700"
                        >
                            Course Code
                        </label>

                        <input
                            id="course-code"
                            type="text"
                            value={courseCode}
                            onChange={(event) => {
                                setCourseCode(event.target.value);
                                setError("");
                            }}
                            placeholder="e.g. CS1130"
                            maxLength={20}
                            autoFocus
                            className="w-full rounded-md border border-gray-300 px-4 py-3 text-sm outline-none focus:border-green-600"
                        />
                    </div>

                    <div>
                        <label
                            htmlFor="course-name"
                            className="mb-2 block text-sm font-medium text-gray-700"
                        >
                            Course Name
                        </label>

                        <input
                            id="course-name"
                            type="text"
                            value={courseName}
                            onChange={(event) => {
                                setCourseName(event.target.value);
                                setError("");
                            }}
                            placeholder="e.g. Introduction to Computing"
                            maxLength={150}
                            className="w-full rounded-md border border-gray-300 px-4 py-3 text-sm outline-none focus:border-green-600"
                        />
                    </div>

                    <div>
                        <label
                            htmlFor="course-college"
                            className="mb-2 block text-sm font-medium text-gray-700"
                        >
                            College
                        </label>

                        <select
                            id="course-college"
                            value={collegeId}
                            onChange={(event) => {
                                setCollegeId(event.target.value);
                                setError("");
                            }}
                            className="w-full rounded-md border border-gray-300 bg-white px-4 py-3 text-sm outline-none focus:border-green-600"
                        >
                            <option value="" disabled>
                                Select a college
                            </option>
                            {colleges.map((college) => (
                                <option
                                    key={college.college_id}
                                    value={college.college_id}
                                >
                                    {college.name}
                                </option>
                            ))}
                        </select>
                    </div>

                    {error && (
                        <p role="alert" className="text-xs text-red-600">
                            {error}
                        </p>
                    )}

                    {/* Modal Actions */}
                    <div className="flex justify-end gap-3 pt-3">
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-md border border-gray-300 px-5 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-100"
                        >
                            Cancel
                        </button>

                        <button
                            type="submit"
                            disabled={isSubmitting}
                            className="rounded-md bg-green-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-60"
                        >
                            Add Course
                        </button>
                    </div>
                </form>
                )}
            </div>
        </div>,
        document.body
    );
}
