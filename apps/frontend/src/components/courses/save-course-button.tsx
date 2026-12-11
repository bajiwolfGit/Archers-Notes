/**
 * File: components/courses/save-course-button.tsx
 *
 * Description:
 * "Save" / "Saved" button that adds a course to, or removes it from, the
 * user's courses (the sidebar's "Courses" list). Used on search results
 * and course pages.
 */

"use client";

import { useState } from "react";

import { useSavedCourses } from "@/context/saved-courses-context";

interface SaveCourseButtonProps {
    courseId: number;
    courseCode: string;
}

export default function SaveCourseButton({
    courseId,
    courseCode,
}: SaveCourseButtonProps) {
    const { isSaved, saveCourse, unsaveCourse } = useSavedCourses();
    const [isSaving, setIsSaving] = useState(false);

    const saved = isSaved(courseId);

    async function toggle() {
        if (isSaving) return;
        setIsSaving(true);

        try {
            if (saved) {
                await unsaveCourse(courseId);
            } else {
                await saveCourse(courseId);
            }
        } catch (error) {
            alert(
                error instanceof Error
                    ? error.message
                    : "Your courses could not be updated."
            );
        } finally {
            setIsSaving(false);
        }
    }

    return (
        <button
            type="button"
            onClick={toggle}
            disabled={isSaving}
            aria-pressed={saved}
            aria-label={
                saved
                    ? `Remove ${courseCode} from your courses`
                    : `Save ${courseCode} to your courses`
            }
            className={
                saved
                    ? "shrink-0 rounded-full border border-[#00A651] bg-[#00A651] px-3 py-1 text-xs text-white hover:bg-green-700 disabled:opacity-60"
                    : "shrink-0 rounded-full border border-[#00A651] px-3 py-1 text-xs text-[#00A651] hover:bg-green-50 disabled:opacity-60"
            }
        >
            {saved ? "Saved" : "Save"}
        </button>
    );
}
