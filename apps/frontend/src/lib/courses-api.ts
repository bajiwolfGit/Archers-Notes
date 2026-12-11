/**
 * File: lib/courses-api.ts
 *
 * Description:
 * Talks to the backend about the user's saved courses (the sidebar's
 * "Courses" list, shared with the courses on their profile) and about
 * requesting new courses for admins to verify.
 */

import { request } from "@/lib/posts-api";

/** A course in the user's list. */
export interface SavedCourse {
    course_id: number;
    code: string;
    name: string;
}

export interface College {
    college_id: number;
    name: string;
}

export interface CourseRequest {
    code: string;
    name: string;
    college_id: number;
}

/** The logged-in user's courses, sorted by code. */
export function fetchSavedCourses(): Promise<SavedCourse[]> {
    return request<SavedCourse[]>("/users/me/courses", { cache: "no-store" });
}

/** Adds a verified course to the user's courses. */
export async function saveCourse(courseId: number): Promise<void> {
    await request("/users/me/courses", {
        method: "POST",
        body: JSON.stringify({ course_id: courseId }),
    });
}

/** Removes a course from the user's courses. */
export async function unsaveCourse(courseId: number): Promise<void> {
    await request(`/users/me/courses/${courseId}`, { method: "DELETE" });
}

/** Colleges a new course can be filed under. */
export function fetchColleges(): Promise<College[]> {
    return request<College[]>("/courses/colleges", { cache: "no-store" });
}

/**
 * Asks for a new course. It is saved unverified, and appears in search
 * (and can be saved) once an admin verifies it.
 */
export function requestCourse(
    payload: CourseRequest
): Promise<SavedCourse & { is_verified: boolean }> {
    return request("/courses", {
        method: "POST",
        body: JSON.stringify(payload),
    });
}
