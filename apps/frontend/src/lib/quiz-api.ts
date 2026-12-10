import { API_URL } from "@/lib/posts-api";

export interface ApiQuizSummary {
    quiz_id: string;
    title: string;
    course: { course_id: number; code: string; name: string };
    question_count: number;
}

export interface ApiQuestion {
    question_id: string;
    prompt: string;
    options: { option_id: string; text: string }[]; // no "is_correct" here
}

export interface ApiQuiz extends ApiQuizSummary {
    questions: ApiQuestion[];
}

export interface SubmitQuizPayload {
    answers: { question_id: string; option_id: string }[];
}

export interface QuizResult {
    score: number;
    total: number;
    results: {
        question_id: string;
        correct_option_id: string;
        selected_option_id: string | null;
        is_correct: boolean;
        explanation?: string;
    }[];
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const response = await fetch(`${API_URL}${path}`, {
        ...init,
        credentials: "include",
        headers: {
            ...(init.body ? { "Content-Type": "application/json" } : {}),
            ...init.headers,
        },
    });

    if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(
            response.status === 401
                ? "Please sign in to continue."
                : (Array.isArray(data?.message) ? data.message.join(" ") : data?.message) ??
                  `Something went wrong (${response.status}).`
        );
    }

    return (await response.json()) as T;
}

export const fetchQuizzes = (courseId?: number) =>
    request<ApiQuizSummary[]>(
        courseId ? `/quizzes?course_id=${courseId}` : "/quizzes"
    );

export const fetchQuiz = (quizId: string) =>
    request<ApiQuiz>(`/quizzes/${encodeURIComponent(quizId)}`, {
        cache: "no-store",
    });

export const submitQuiz = (quizId: string, payload: SubmitQuizPayload) =>
    request<QuizResult>(`/quizzes/${encodeURIComponent(quizId)}/submit`, {
        method: "POST",
        body: JSON.stringify(payload),
    });