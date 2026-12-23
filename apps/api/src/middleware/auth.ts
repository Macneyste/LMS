import type { NextFunction, Request, Response } from "express";
import type { Role } from "@learnova/constants";
import { allowedOrigins } from "../config/env";
import { prisma } from "../lib/prisma";
import { verifyAccessToken } from "../lib/tokens";
import type { AuthUser } from "../types/express";
import { ApiError } from "../utils/http";
import { safeEqual } from "../utils/crypto";

export const ACCESS_COOKIE = "lv_access";
export const REFRESH_COOKIE = "lv_refresh";
export const CSRF_COOKIE = "lv_csrf";
export const CSRF_HEADER = "x-csrf-token";

const UNSAFE = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function bearer(req: Request): string | null {
  const h = req.headers.authorization;
  if (!h) return null;
  const [scheme, value] = h.split(" ");
  return scheme?.toLowerCase() === "bearer" && value ? value.trim() : null;
}

/**
 * Resolve the signed-in user from a bearer token (mobile) or the HttpOnly
 * access cookie (web). Every request re-checks the session and account status
 * so revoked sessions and deactivated accounts are rejected immediately.
 */
export async function resolveUser(token: string, via: AuthUser["via"]): Promise<AuthUser | null> {
  const claims = verifyAccessToken(token);
  if (!claims) return null;
  const session = await prisma.session.findUnique({
    where: { id: claims.sid },
    select: {
      revokedAt: true,
      expiresAt: true,
      user: {
        select: {
          id: true,
          role: true,
          status: true,
          email: true,
          firstName: true,
          lastName: true,
          deletedAt: true,
          setting: { select: { timezone: true } },
        },
      },
    },
  });
  if (!session || session.revokedAt || session.expiresAt < new Date()) return null;
  const u = session.user;
  if (u.id !== claims.sub || u.status !== "ACTIVE" || u.deletedAt) return null;
  return {
    id: u.id,
    sessionId: claims.sid,
    // The role always comes from the database, never from the client.
    role: u.role,
    email: u.email,
    firstName: u.firstName,
    lastName: u.lastName,
    timezone: u.setting?.timezone ?? "UTC",
    via,
  };
}

function checkCsrf(req: Request) {
  if (!UNSAFE.has(req.method)) return;
  const origin = req.headers.origin;
  if (origin && !allowedOrigins.includes(origin)) throw ApiError.forbidden("Cross-site request blocked");
  const header = req.headers[CSRF_HEADER];
  const cookie = req.cookies?.[CSRF_COOKIE];
  if (typeof header !== "string" || typeof cookie !== "string" || !safeEqual(header, cookie)) {
    throw new ApiError(403, "CSRF_FAILED", "Your session security token is missing. Refresh the page and try again.");
  }
}

/** Populate req.user when credentials are present; never rejects. */
export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const token = bearer(req);
  if (token) req.user = (await resolveUser(token, "bearer")) ?? undefined;
  else if (req.cookies?.[ACCESS_COOKIE]) req.user = (await resolveUser(req.cookies[ACCESS_COOKIE], "cookie")) ?? undefined;
  next();
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const token = bearer(req);
  let user: AuthUser | null = null;
  if (token) {
    user = await resolveUser(token, "bearer");
  } else if (req.cookies?.[ACCESS_COOKIE]) {
    user = await resolveUser(req.cookies[ACCESS_COOKIE], "cookie");
    if (user) checkCsrf(req);
  }
  if (!user) {
    throw ApiError.unauthorized("Your session has expired. Please sign in again.", "SESSION_EXPIRED");
  }
  req.user = user;
  next();
}

export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) throw ApiError.unauthorized();
    if (!roles.includes(req.user.role)) throw ApiError.forbidden();
    next();
  };
}

export function currentUser(req: Request): AuthUser {
  if (!req.user) throw ApiError.unauthorized();
  return req.user;
}
