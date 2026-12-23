import { createApiClient, toApiError, type ApiClientError } from "@learnova/api-client";

/** Base path of the REST API. The Vite dev server and Nginx proxy it to the API service. */
export const API_BASE = `${(import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "")}/api/v1`;

let expiredHandler: () => void = () => {};

/** Register what happens when the refresh token is no longer accepted. */
export function onSessionExpired(handler: () => void) {
  expiredHandler = handler;
}

/** Web client: HttpOnly cookies + CSRF header. Tokens never reach JavaScript. */
export const api = createApiClient({
  baseURL: API_BASE,
  mode: "cookie",
  onSessionExpired: () => expiredHandler(),
});

/** Human message for an error thrown by the API client. */
export function errorMessage(error: unknown, fallback = "Something went wrong. Please try again.") {
  if (!error) return fallback;
  const e = toApiError(error);
  return e.message || fallback;
}

/** Field errors from a 422 response, keyed by input name. */
export function fieldErrors(error: unknown): Record<string, string> {
  if (!error) return {};
  return (toApiError(error) as ApiClientError).fields ?? {};
}

export { toApiError };
