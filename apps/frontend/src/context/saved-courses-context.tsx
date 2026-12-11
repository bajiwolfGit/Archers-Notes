/**
 * File: context/saved-courses-context.tsx
 *
 * Description:
 * Shares the logged-in user's saved courses between the sidebar, the search
 * page and the course pages, so saving a course anywhere updates the
 * sidebar right away.
 */

"use client";

import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useState,
    type ReactNode,
} from "react";

import {
    fetchSavedCourses,
    saveCourse as saveCourseRequest,
    unsaveCourse as unsaveCourseRequest,
    type SavedCourse,
} from "@/lib/courses-api";

interface SavedCoursesContextType {
    savedCourses: SavedCourse[];
    // False until the list has loaded once
    isLoaded: boolean;
    isSaved: (courseId: number) => boolean;
    saveCourse: (courseId: number) => Promise<void>;
    unsaveCourse: (courseId: number) => Promise<void>;
    refreshSavedCourses: () => Promise<void>;
}

const SavedCoursesContext = createContext<
    SavedCoursesContextType | undefined
>(undefined);

export function SavedCoursesProvider({ children }: { children: ReactNode }) {
    const [savedCourses, setSavedCourses] = useState<SavedCourse[]>([]);
    const [isLoaded, setIsLoaded] = useState(false);

    const refreshSavedCourses = useCallback(async () => {
        const courses = await fetchSavedCourses();
        setSavedCourses(courses);
        setIsLoaded(true);
    }, []);

    useEffect(() => {
        let isCurrent = true;

        fetchSavedCourses()
            .then((courses) => {
                if (!isCurrent) return;
                setSavedCourses(courses);
                setIsLoaded(true);
            })
            .catch((error) => {
                console.error("Failed to load saved courses:", error);
            });

        return () => {
            isCurrent = false;
        };
    }, []);

    const isSaved = useCallback(
        (courseId: number) =>
            savedCourses.some((course) => course.course_id === courseId),
        [savedCourses]
    );

    const saveCourse = useCallback(
        async (courseId: number) => {
            await saveCourseRequest(courseId);
            await refreshSavedCourses();
        },
        [refreshSavedCourses]
    );

    const unsaveCourse = useCallback(
        async (courseId: number) => {
            await unsaveCourseRequest(courseId);
            await refreshSavedCourses();
        },
        [refreshSavedCourses]
    );

    return (
        <SavedCoursesContext.Provider
            value={{
                savedCourses,
                isLoaded,
                isSaved,
                saveCourse,
                unsaveCourse,
                refreshSavedCourses,
            }}
        >
            {children}
        </SavedCoursesContext.Provider>
    );
}

export function useSavedCourses() {
    const context = useContext(SavedCoursesContext);

    if (!context) {
        throw new Error(
            "useSavedCourses must be used within a SavedCoursesProvider"
        );
    }

    return context;
}

/** Same as useSavedCourses, but undefined outside a SavedCoursesProvider. */
export function useOptionalSavedCourses() {
    return useContext(SavedCoursesContext);
}
