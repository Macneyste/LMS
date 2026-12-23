/**
 * Public runtime configuration. Only EXPO_PUBLIC_* values are bundled into the
 * app, so nothing here may be a secret: the API keeps every private key.
 */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:4000").replace(/\/$/, "");
export const API_BASE = `${API_URL}/api/v1`;
