import { createHmac } from "node:crypto";
import jwt from "jsonwebtoken";
import type { Role } from "@learnova/constants";
import { durationMs, env } from "../config/env";
import { randomToken, safeEqual } from "../utils/crypto";

export interface AccessClaims {
  sub: string;
  sid: string;
  role: Role;
}

const ISSUER = "learnova-api";
const AUDIENCE = "learnova";

export function signAccessToken(claims: AccessClaims): { token: string; expiresAt: Date } {
  const ttl = durationMs(env.ACCESS_TOKEN_EXPIRY);
  const token = jwt.sign({ sid: claims.sid, role: claims.role }, env.JWT_ACCESS_SECRET, {
    algorithm: "HS256",
    subject: claims.sub,
    issuer: ISSUER,
    audience: AUDIENCE,
    expiresIn: Math.floor(ttl / 1000),
  });
  return { token, expiresAt: new Date(Date.now() + ttl) };
}

export function verifyAccessToken(token: string): AccessClaims | null {
  try {
    const payload = jwt.verify(token, env.JWT_ACCESS_SECRET, {
      algorithms: ["HS256"],
      issuer: ISSUER,
      audience: AUDIENCE,
    }) as jwt.JwtPayload;
    if (typeof payload.sub !== "string" || typeof payload.sid !== "string" || typeof payload.role !== "string") return null;
    return { sub: payload.sub, sid: payload.sid, role: payload.role as Role };
  } catch {
    return null;
  }
}

/**
 * Refresh tokens are opaque random strings bound to a session row; they are
 * additionally signed so a database leak alone cannot mint valid tokens.
 * Format: `<sessionId>.<random>.<hmac>`.
 */

export function createRefreshToken(sessionId: string): string {
  const raw = `${sessionId}.${randomToken(32)}`;
  const mac = createHmac("sha256", env.JWT_REFRESH_SECRET).update(raw).digest("base64url");
  return `${raw}.${mac}`;
}

export function parseRefreshToken(token: string): { sessionId: string } | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const raw = `${parts[0]}.${parts[1]}`;
  const mac = createHmac("sha256", env.JWT_REFRESH_SECRET).update(raw).digest("base64url");
  if (!safeEqual(mac, parts[2])) return null;
  return { sessionId: parts[0] };
}

export const refreshTtlMs = () => durationMs(env.REFRESH_TOKEN_EXPIRY);
export const accessTtlMs = () => durationMs(env.ACCESS_TOKEN_EXPIRY);
