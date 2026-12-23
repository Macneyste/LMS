import type { Response } from "express";

/** Error with an HTTP status and a stable machine-readable code. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }

  static badRequest(message = "The request is invalid", details?: unknown) {
    return new ApiError(400, "BAD_REQUEST", message, details);
  }
  static validation(details: unknown, message = "Please correct the highlighted fields") {
    return new ApiError(422, "VALIDATION_ERROR", message, details);
  }
  static unauthorized(message = "Please sign in to continue", code = "UNAUTHORIZED") {
    return new ApiError(401, code, message);
  }
  static forbidden(message = "You do not have permission to do that") {
    return new ApiError(403, "FORBIDDEN", message);
  }
  static notFound(what = "Resource") {
    return new ApiError(404, "NOT_FOUND", `${what} not found`);
  }
  static conflict(message: string, details?: unknown) {
    return new ApiError(409, "CONFLICT", message, details);
  }
  static tooMany(message = "Too many attempts. Please try again later.") {
    return new ApiError(429, "RATE_LIMITED", message);
  }
  static unavailable(message: string) {
    return new ApiError(503, "SERVICE_UNAVAILABLE", message);
  }
}

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

/** `{ data }` envelope used by every successful response. */
export function ok<T>(res: Response, data: T, status = 200) {
  return res.status(status).json({ data });
}

export function created<T>(res: Response, data: T) {
  return ok(res, data, 201);
}

export function noContent(res: Response) {
  return res.status(204).end();
}

export function paginated<T>(res: Response, data: T[], meta: { page: number; pageSize: number; total: number }) {
  const body: { data: T[]; meta: PageMeta } = {
    data,
    meta: { ...meta, totalPages: Math.max(1, Math.ceil(meta.total / meta.pageSize)) },
  };
  return res.json(body);
}

export function pageArgs(q: { page: number; pageSize: number }) {
  return { skip: (q.page - 1) * q.pageSize, take: q.pageSize };
}
