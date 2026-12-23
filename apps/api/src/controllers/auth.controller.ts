import type { CookieOptions, Request, Response } from "express";
import { z } from "zod";
import {
  activateAccountSchema,
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  refreshSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  verifyResetCodeSchema,
} from "@learnova/validation";
import { durationMs, env, isProduction } from "../config/env";
import { ACCESS_COOKIE, CSRF_COOKIE, optionalAuth, REFRESH_COOKIE } from "../middleware/auth";
import { loginLimiter, recoveryLimiter, refreshLimiter } from "../middleware/rate-limit";
import { prisma } from "../lib/prisma";
import { parseRefreshToken } from "../lib/tokens";
import * as auth from "../services/auth.service";
import { randomToken } from "../utils/crypto";
import { ApiError } from "../utils/http";
import { createRoutes } from "../utils/router";
import { serializeMe } from "../services/serializers";

const r = createRoutes("/auth", "Authentication");

const secure = env.COOKIE_SECURE || isProduction;
const baseCookie: CookieOptions = { httpOnly: true, secure, sameSite: "lax", domain: env.COOKIE_DOMAIN };

function setWebCookies(res: Response, s: auth.IssuedSession): string {
  const csrf = randomToken(24);
  res.cookie(ACCESS_COOKIE, s.accessToken, { ...baseCookie, path: "/", maxAge: durationMs(env.ACCESS_TOKEN_EXPIRY) });
  res.cookie(REFRESH_COOKIE, s.refreshToken, { ...baseCookie, path: "/api/v1/auth", maxAge: s.refreshTokenExpiresAt.getTime() - Date.now() });
  res.cookie(CSRF_COOKIE, csrf, { ...baseCookie, httpOnly: false, path: "/", maxAge: s.refreshTokenExpiresAt.getTime() - Date.now() });
  return csrf;
}

function clearWebCookies(res: Response) {
  res.clearCookie(ACCESS_COOKIE, { ...baseCookie, path: "/" });
  res.clearCookie(REFRESH_COOKIE, { ...baseCookie, path: "/api/v1/auth" });
  res.clearCookie(CSRF_COOKIE, { ...baseCookie, httpOnly: false, path: "/" });
}

function meta(req: Request, platform?: auth.SessionMeta["platform"], deviceName?: string): auth.SessionMeta {
  return { platform, deviceName, userAgent: req.headers["user-agent"], ipAddress: req.ip };
}

const isMobile = (platform?: string) => platform === "IOS" || platform === "ANDROID";

/** Web: tokens go into HttpOnly cookies. Mobile: tokens are returned for SecureStore. */
function sessionResponse(res: Response, session: auth.IssuedSession, mobile: boolean) {
  if (mobile) {
    return {
      accessToken: session.accessToken,
      accessTokenExpiresAt: session.accessTokenExpiresAt,
      refreshToken: session.refreshToken,
      refreshTokenExpiresAt: session.refreshTokenExpiresAt,
    };
  }
  const csrfToken = setWebCookies(res, session);
  return { csrfToken, accessTokenExpiresAt: session.accessTokenExpiresAt };
}

r.post("/login", { summary: "Sign in with email and password", isPublic: true, body: loginSchema, status: 200, use: [loginLimiter] }, async ({ body, req, res }) => {
  const { user, session } = await auth.login(body.email, body.password, meta(req, body.platform, body.deviceName), req);
  return { user: await serializeMe(user), ...sessionResponse(res, session, isMobile(body.platform)) };
});

r.post("/refresh", { summary: "Rotate the refresh token and issue a new access token", isPublic: true, body: refreshSchema, status: 200, use: [refreshLimiter] }, async ({ body, req, res }) => {
  const fromBody = body.refreshToken;
  const token = fromBody ?? req.cookies?.[REFRESH_COOKIE];
  if (!token) throw ApiError.unauthorized("Your session has expired. Please sign in again.", "SESSION_EXPIRED");
  try {
    const session = await auth.refresh(token);
    return sessionResponse(res, session, Boolean(fromBody));
  } catch (err) {
    if (!fromBody) clearWebCookies(res);
    throw err;
  }
});

r.post("/logout", { summary: "Sign out of this device", isPublic: true, body: refreshSchema, use: [optionalAuth] }, async ({ body, req, res }) => {
  if (req.user) {
    await auth.revokeSession(req.user.sessionId);
  } else {
    const token = body.refreshToken ?? req.cookies?.[REFRESH_COOKIE];
    const parsed = token ? parseRefreshToken(token) : null;
    if (parsed) await auth.revokeSession(parsed.sessionId);
  }
  clearWebCookies(res);
  return undefined;
});

r.post("/logout-all", { summary: "Sign out of every device" }, async ({ user, res }) => {
  await auth.revokeAllSessions(user.id, "logout_all");
  clearWebCookies(res);
  return undefined;
});

r.post("/forgot-password", { summary: "Email a password reset code and link", isPublic: true, body: forgotPasswordSchema, status: 202, use: [recoveryLimiter] }, async ({ body, req }) => {
  await auth.forgotPassword(body.email, req);
  return { message: "If an account exists for that email, a reset code is on its way." };
});

r.post("/verify-reset-code", { summary: "Exchange the 6-digit reset code for a reset token", isPublic: true, body: verifyResetCodeSchema, status: 200, use: [recoveryLimiter] }, async ({ body }) => {
  return { resetToken: await auth.verifyResetCode(body.email, body.code) };
});

r.post("/reset-password", { summary: "Set a new password with a reset token or code", isPublic: true, body: resetPasswordSchema, status: 200, use: [recoveryLimiter] }, async ({ body, req }) => {
  await auth.resetPassword(body, req);
  return { message: "Your password has been reset. Sign in with your new password." };
});

r.post("/change-password", { summary: "Change the signed-in user's password", body: changePasswordSchema, status: 200 }, async ({ body, user, req }) => {
  await auth.changePassword(user.id, user.sessionId, body.currentPassword, body.password, body.signOutOtherDevices, req);
  return { message: "Password updated" };
});

r.post("/verify-email", { summary: "Confirm an email address with a link token or code", isPublic: true, body: verifyEmailSchema, status: 200, use: [optionalAuth, recoveryLimiter] }, async ({ body, req }) => {
  await auth.verifyEmail(body, req.user?.id);
  return { message: "Email verified" };
});

r.post("/resend-verification", { summary: "Send a new email verification code", status: 202, use: [recoveryLimiter] }, async ({ user }) => {
  await auth.sendEmailVerification(user.id);
  return { message: "Verification email sent" };
});

r.get("/invitation", { summary: "Describe an activation invitation", isPublic: true, query: z.object({ token: z.string().min(20).max(200) }) }, async ({ query }) => {
  return auth.describeInvitation(query.token);
});

r.post("/activate", { summary: "Activate an invited account by choosing a password", isPublic: true, body: activateAccountSchema, status: 200, use: [recoveryLimiter] }, async ({ body, req }) => {
  const result = await auth.activateAccount(body.token, body.password, req);
  return { ...result, message: "Your account is active. You can sign in now." };
});

r.get("/me", { summary: "The signed-in user" }, async ({ user }) => {
  const me = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: auth.authUserSelect });
  return serializeMe(me);
});

r.get("/sessions", { summary: "Signed-in devices" }, async ({ user }) => {
  const sessions = await prisma.session.findMany({
    where: { userId: user.id, revokedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { lastSeenAt: "desc" },
    select: { id: true, platform: true, deviceName: true, userAgent: true, ipAddress: true, createdAt: true, lastSeenAt: true },
  });
  return sessions.map((s) => ({ ...s, current: s.id === user.sessionId }));
});

r.delete("/sessions/:id", { summary: "Sign out a specific device" }, async ({ user, params }) => {
  const session = await prisma.session.findFirst({ where: { id: params.id, userId: user.id } });
  if (!session) throw ApiError.notFound("Session");
  await auth.revokeSession(session.id, "revoked_by_user");
  return undefined;
});

export const authRouter = r.router;
