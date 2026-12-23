import { createHttp, type ClientOptions } from "./client";
import { createEndpoints } from "./endpoints";

export { ApiClientError, createHttp, qs, toApiError, type ClientOptions, type Http, type TokenStore } from "./client";
export { createEndpoints, type Endpoints } from "./endpoints";

/** Create the HTTP client and typed endpoints in one call. */
export function createApiClient(options: ClientOptions) {
  const http = createHttp(options);
  return { http, ...createEndpoints(http) };
}

export type ApiClient = ReturnType<typeof createApiClient>;
