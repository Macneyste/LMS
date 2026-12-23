import type { Request } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { isTest } from "../config/env";
import { ApiError } from "../utils/http";

function limiter(opts: { windowMinutes: number; limit: number; perEmail?: boolean; message?: string }) {
  return rateLimit({
    windowMs: opts.windowMinutes * 60_000,
    limit: opts.limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    // Tests opt in explicitly so suites are not throttled by each other.
    skip: (req) => isTest && req.headers["x-test-rate-limit"] !== "on",
    keyGenerator: (req: Request) => {
      const ip = ipKeyGenerator(req.ip ?? "unknown");
      const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
      return opts.perEmail && email ? `${ip}:${email}` : ip;
    },
    handler: (_req, _res, next) => next(ApiError.tooMany(opts.message)),
  });
}

/** 10 sign-in attempts per 15 minutes per IP and email. */
export const loginLimiter = limiter({ windowMinutes: 15, limit: 10, perEmail: true, message: "Too many sign-in attempts. Please wait a few minutes and try again." });

/** Password-reset and verification flows. */
export const recoveryLimiter = limiter({ windowMinutes: 15, limit: 8, perEmail: true });

/** Token refresh. */
export const refreshLimiter = limiter({ windowMinutes: 5, limit: 60 });

/** General API ceiling per IP. */
export const apiLimiter = limiter({ windowMinutes: 15, limit: 3000 });

/** Uploads per IP. */
export const uploadLimiter = limiter({ windowMinutes: 15, limit: 200 });
