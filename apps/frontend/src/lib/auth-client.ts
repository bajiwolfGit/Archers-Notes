import { createAuthClient } from "better-auth/react";

// NEXT_PUBLIC_BACKEND_URL may include the API prefix (".../api"), which
// posts-api.ts expects. Better Auth adds its own "/api/auth" path only when the
// base URL has no path, so the prefix is stripped here.
const backendOrigin = process.env.NEXT_PUBLIC_BACKEND_URL?.replace(
  /\/api\/?$/,
  ""
);

export const authClient = createAuthClient({
  baseURL:
    backendOrigin ||
    (typeof window !== "undefined" && window.location.hostname !== "localhost"
      ? window.location.origin
      : "http://localhost:5000"),
});