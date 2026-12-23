import axios, { AxiosError, type AxiosInstance, type AxiosRequestConfig, type InternalAxiosRequestConfig } from "axios";
import type { ApiErrorBody, MobileSession, Page } from "@learnova/shared-types";

/**
 * HTTP client shared by web and mobile.
 *
 * - `cookie` mode (web): the API sets HttpOnly cookies; the client sends
 *   credentials and echoes the readable `lv_csrf` cookie in `X-CSRF-Token`
 *   on unsafe requests. Tokens are never visible to JavaScript.
 * - `bearer` mode (mobile): tokens come back in the response body and are
 *   kept in the platform's secure storage through `tokens`.
 *
 * On a 401 the client refreshes once (single flight) and retries; if that
 * fails it calls `onSessionExpired`.
 */

export interface TokenStore {
  getAccessToken(): Promise<string | null> | string | null;
  getRefreshToken(): Promise<string | null> | string | null;
  setTokens(session: Pick<MobileSession, "accessToken" | "refreshToken">): Promise<void> | void;
  clear(): Promise<void> | void;
}

export interface ClientOptions {
  baseURL: string;
  mode: "cookie" | "bearer";
  tokens?: TokenStore;
  onSessionExpired?: () => void;
  /** Read a cookie (web). Defaults to document.cookie. */
  readCookie?: (name: string) => string | null;
  timeoutMs?: number;
}

export class ApiClientError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
    readonly fields: Record<string, string> = {},
    readonly requestId?: string,
  ) {
    super(message);
    this.name = "ApiClientError";
  }

  get isValidation() {
    return this.status === 422;
  }
}

const UNSAFE = new Set(["post", "put", "patch", "delete"]);
const NO_REFRESH = ["/auth/login", "/auth/refresh", "/auth/logout", "/auth/forgot-password", "/auth/reset-password", "/auth/verify-reset-code", "/auth/activate"];

function browserCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.split("; ").find((c) => c.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

export function toApiError(err: unknown): ApiClientError {
  if (err instanceof ApiClientError) return err;
  if (axios.isAxiosError(err)) {
    const body = err.response?.data as Partial<ApiErrorBody> | undefined;
    if (body?.error) {
      return new ApiClientError(body.error.message, err.response?.status ?? 0, body.error.code, body.error.details?.fields ?? {}, body.error.requestId);
    }
    if (!err.response) return new ApiClientError("Unable to reach the server. Check your connection and try again.", 0, "NETWORK_ERROR");
    return new ApiClientError("Something went wrong. Please try again.", err.response.status, "HTTP_ERROR");
  }
  return new ApiClientError(err instanceof Error ? err.message : "Something went wrong.", 0, "UNKNOWN");
}

export interface Http {
  axios: AxiosInstance;
  get<T>(url: string, config?: AxiosRequestConfig): Promise<T>;
  page<T>(url: string, config?: AxiosRequestConfig): Promise<Page<T>>;
  post<T>(url: string, body?: unknown, config?: AxiosRequestConfig): Promise<T>;
  patch<T>(url: string, body?: unknown, config?: AxiosRequestConfig): Promise<T>;
  put<T>(url: string, body?: unknown, config?: AxiosRequestConfig): Promise<T>;
  delete<T = void>(url: string, config?: AxiosRequestConfig): Promise<T>;
  refresh(): Promise<boolean>;
}

export function createHttp(options: ClientOptions): Http {
  const instance = axios.create({
    baseURL: options.baseURL.replace(/\/$/, ""),
    timeout: options.timeoutMs ?? 30_000,
    withCredentials: options.mode === "cookie",
    headers: { Accept: "application/json" },
  });
  const readCookie = options.readCookie ?? browserCookie;

  instance.interceptors.request.use(async (config) => {
    if (options.mode === "cookie") {
      if (UNSAFE.has((config.method ?? "get").toLowerCase())) {
        const csrf = readCookie("lv_csrf");
        if (csrf) config.headers.set("X-CSRF-Token", csrf);
      }
    } else if (options.tokens) {
      const token = await options.tokens.getAccessToken();
      if (token) config.headers.set("Authorization", `Bearer ${token}`);
    }
    return config;
  });

  let refreshing: Promise<boolean> | null = null;

  async function doRefresh(): Promise<boolean> {
    try {
      if (options.mode === "cookie") {
        await instance.post("/auth/refresh", {}, { headers: { "X-CSRF-Token": readCookie("lv_csrf") ?? "" } });
        return true;
      }
      const refreshToken = await options.tokens?.getRefreshToken();
      if (!refreshToken) return false;
      const res = await instance.post<{ data: MobileSession }>("/auth/refresh", { refreshToken });
      await options.tokens?.setTokens(res.data.data);
      return true;
    } catch {
      await options.tokens?.clear();
      return false;
    }
  }

  function refresh() {
    refreshing ??= doRefresh().finally(() => {
      refreshing = null;
    });
    return refreshing;
  }

  instance.interceptors.response.use(undefined, async (error: AxiosError) => {
    const config = error.config as (InternalAxiosRequestConfig & { _retried?: boolean }) | undefined;
    const url = config?.url ?? "";
    if (error.response?.status === 401 && config && !config._retried && !NO_REFRESH.some((p) => url.includes(p))) {
      config._retried = true;
      if (await refresh()) return instance.request(config);
      options.onSessionExpired?.();
    }
    throw toApiError(error);
  });

  const unwrap = <T>(p: Promise<{ data: { data: T } | undefined; status: number }>) => p.then((r) => (r.status === 204 ? (undefined as T) : (r.data as { data: T }).data));

  return {
    axios: instance,
    get: (url, config) => unwrap(instance.get(url, config)),
    page: (url, config) => instance.get(url, config).then((r) => r.data as Page<never>),
    post: (url, body, config) => unwrap(instance.post(url, body, config)),
    patch: (url, body, config) => unwrap(instance.patch(url, body, config)),
    put: (url, body, config) => unwrap(instance.put(url, body, config)),
    delete: (url, config) => unwrap(instance.delete(url, config)),
    refresh,
  };
}

/** Build a query string, skipping empty values. */
export function qs(params: Record<string, string | number | boolean | null | undefined>) {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") s.set(k, String(v));
  const out = s.toString();
  return out ? `?${out}` : "";
}
