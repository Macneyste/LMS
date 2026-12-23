import { createApiClient, toApiError } from "@learnova/api-client";
import { API_BASE } from "./config";
import { tokenStore } from "./tokens";

let expiredHandler: () => void = () => {};

/** Register what happens when the refresh token is no longer accepted. */
export function onSessionExpired(handler: () => void) {
  expiredHandler = handler;
}

/** Mobile client: bearer tokens from secure storage, refreshed once on a 401. */
export const api = createApiClient({
  baseURL: API_BASE,
  mode: "bearer",
  tokens: tokenStore,
  onSessionExpired: () => expiredHandler(),
});

export function errorMessage(error: unknown, fallback = "Something went wrong. Please try again.") {
  if (!error) return fallback;
  return toApiError(error).message || fallback;
}

export function fieldErrors(error: unknown): Record<string, string> {
  if (!error) return {};
  return toApiError(error).fields ?? {};
}
