/**
 * Description:
 * Handles requests to the backend's users endpoints.
 */

import { API_URL } from "@/lib/posts-api";


// Get the reports
export interface ApiReports {
    id: string;
    reason: string;
    title: string;
    description: string;
}


