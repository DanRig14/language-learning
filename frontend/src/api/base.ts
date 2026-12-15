/**
 * Centralized API base URL resolution for Tulumi frontend.
 *
 * - Production builds MUST provide `VITE_API_URL` (e.g. https://tulumi-api.onrender.com/api/v1).
 * - Local development (`import.meta.env.DEV`) defaults to http://localhost:8000/api/v1.
 */

const rawEnvUrl = (import.meta.env.VITE_API_URL as string | undefined)?.trim();

if (!rawEnvUrl && !import.meta.env.DEV) {
  console.error(
    "[Tulumi] VITE_API_URL is not configured. Set VITE_API_URL in your Vercel environment variables."
  );
}

export const API_BASE: string = (
  rawEnvUrl || (import.meta.env.DEV ? "http://localhost:8000/api/v1" : "/api/v1")
).replace(/\/+$/, "");

export const API_ORIGIN: string = API_BASE.replace(/\/api\/v1$/, "");
