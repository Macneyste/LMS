import { AUTH_LIMITS, ROLE_LABELS, type ClientPlatform, type Role } from "@learnova/constants";
import { env } from "../config/env";
import { logger } from "../config/logger";
import { renderEmail } from "../lib/mailer";
import { burnPasswordCheck, hashPassword, needsRehash, verifyPassword } from "../lib/password";
import { prisma, type Db } from "../lib/prisma";
import { createRefreshToken, parseRefreshToken, refreshTtlMs, signAccessToken } from "../lib/tokens";
import { randomCode, randomToken, sha256 } from "../utils/crypto";
import { ApiError } from "../utils/http";
import { audit } from "./audit.service";
import { queueEmail } from "./notification.service";
import { getSystemSettings } from "./settings.service";
import type { Request } from "express";

export interface SessionMeta {
  platform?: ClientPlatform;
  deviceName?: string;
  userAgent?: string;
  ipAddress?: string;
}

export interface IssuedSession {
  sessionId: string;
  accessToken: string;
  accessTokenExpiresAt: Date;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
}

const INVALID_LOGIN = "The email or password you entered is incorrect.";
/** A rotated refresh token may be replayed within this window (parallel tabs). */
const ROTATION_GRACE_MS = 15_000;

export const authUserSelect = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  phone: true,
  avatarUrl: true,
  role: true,
  status: true,
  emailVerifiedAt: true,
  lastLoginAt: true,
  createdAt: true,
  studentProfile: { select: { studentNumber: true, academicLevel: true, program: true, enrollmentDate: true } },
  teacherProfile: { select: { teacherNumber: true, title: true, department: true, specialization: true, qualification: true, biography: true } },
  adminProfile: { select: { adminNumber: true, jobTitle: true, department: true } },
  setting: { select: { timezone: true, locale: true } },
} as const;

export async function issueSession(userId: string, role: Role, meta: SessionMeta, db: Db = prisma): Promise<IssuedSession> {
  const refreshTokenExpiresAt = new Date(Date.now() + refreshTtlMs());
  const session = await db.session.create({
    data: {
      userId,
      platform: meta.platform ?? "WEB",
      deviceName: meta.deviceName?.slice(0, 120),
      userAgent: meta.userAgent?.slice(0, 512),
      ipAddress: meta.ipAddress?.slice(0, 64),
      expiresAt: refreshTokenExpiresAt,
    },
  });
  const refreshToken = createRefreshToken(session.id);
  await db.refreshToken.create({ data: { sessionId: session.id, tokenHash: sha256(refreshToken), expiresAt: refreshTokenExpiresAt } });
  const access = signAccessToken({ sub: userId, sid: session.id, role });
  return { sessionId: session.id, accessToken: access.token, accessTokenExpiresAt: access.expiresAt, refreshToken, refreshTokenExpiresAt };
}

export async function login(emailAddress: string, password: string, meta: SessionMeta, req?: Request) {
  const settings = await getSystemSettings();
  const user = await prisma.user.findUnique({ where: { email: emailAddress } });

  if (!user || user.deletedAt) {
    await burnPasswordCheck(password);
    throw ApiError.unauthorized(INVALID_LOGIN, "INVALID_CREDENTIALS");
  }

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    const minutes = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60_000);
    throw new ApiError(423, "ACCOUNT_LOCKED", `Too many failed attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`);
  }

  const valid = await verifyPassword(user.passwordHash, password);
  if (!valid) {
    const attempts = user.failedLoginAttempts + 1;
    const lock = attempts >= settings.security.maxFailedLogins;
    await prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: lock ? 0 : attempts,
        lockedUntil: lock ? new Date(Date.now() + settings.security.lockMinutes * 60_000) : null,
      },
    });
    await audit({ actorId: user.id, action: lock ? "auth.locked" : "auth.login_failed", entityType: "User", entityId: user.id, req });
    throw ApiError.unauthorized(INVALID_LOGIN, "INVALID_CREDENTIALS");
  }

  if (user.status === "INVITED") {
    throw new ApiError(403, "ACCOUNT_NOT_ACTIVATED", "Activate your account from the invitation email before signing in.");
  }
  if (user.status !== "ACTIVE") {
    throw new ApiError(403, "ACCOUNT_DISABLED", "This account has been deactivated. Contact your administrator.");
  }

  const updates: { failedLoginAttempts: number; lockedUntil: null; lastLoginAt: Date; passwordHash?: string } = {
    failedLoginAttempts: 0,
    lockedUntil: null,
    lastLoginAt: new Date(),
  };
  if (user.passwordHash && needsRehash(user.passwordHash)) updates.passwordHash = await hashPassword(password);
  await prisma.user.update({ where: { id: user.id }, data: updates });

  const session = await issueSession(user.id, user.role, meta);
  await audit({ actorId: user.id, action: "auth.login", entityType: "Session", entityId: session.sessionId, metadata: { platform: meta.platform ?? "WEB" }, req });
  const profile = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: authUserSelect });
  return { user: profile, session };
}

/** Rotate a refresh token. Replaying an old token revokes the session. */
export async function refresh(token: string) {
  const parsed = parseRefreshToken(token);
  if (!parsed) throw ApiError.unauthorized("Your session has expired. Please sign in again.", "SESSION_EXPIRED");

  const row = await prisma.refreshToken.findUnique({
    where: { tokenHash: sha256(token) },
    include: { session: { include: { user: { select: { id: true, role: true, status: true, deletedAt: true } } } } },
  });
  const expired = () => ApiError.unauthorized("Your session has expired. Please sign in again.", "SESSION_EXPIRED");
  if (!row || row.sessionId !== parsed.sessionId) throw expired();

  const { session } = row;
  if (session.revokedAt || row.revokedAt || row.expiresAt < new Date() || session.expiresAt < new Date()) throw expired();
  if (session.user.status !== "ACTIVE" || session.user.deletedAt) throw expired();

  if (row.rotatedAt && Date.now() - row.rotatedAt.getTime() > ROTATION_GRACE_MS) {
    await prisma.session.update({ where: { id: session.id }, data: { revokedAt: new Date(), revokedReason: "refresh_token_reuse" } });
    await audit({ actorId: session.userId, action: "auth.refresh_reuse", entityType: "Session", entityId: session.id });
    logger.warn({ sessionId: session.id }, "refresh token reuse detected — session revoked");
    throw expired();
  }

  const next = createRefreshToken(session.id);
  const nextRow = await prisma.refreshToken.create({
    data: { sessionId: session.id, tokenHash: sha256(next), expiresAt: session.expiresAt },
  });
  await prisma.$transaction([
    prisma.refreshToken.update({ where: { id: row.id }, data: { rotatedAt: row.rotatedAt ?? new Date(), replacedById: row.replacedById ?? nextRow.id } }),
    prisma.session.update({ where: { id: session.id }, data: { lastSeenAt: new Date() } }),
  ]);

  const access = signAccessToken({ sub: session.userId, sid: session.id, role: session.user.role });
  return {
    sessionId: session.id,
    accessToken: access.token,
    accessTokenExpiresAt: access.expiresAt,
    refreshToken: next,
    refreshTokenExpiresAt: session.expiresAt,
  } satisfies IssuedSession;
}

export async function revokeSession(sessionId: string, reason = "logout") {
  await prisma.session.updateMany({ where: { id: sessionId, revokedAt: null }, data: { revokedAt: new Date(), revokedReason: reason } });
  await prisma.refreshToken.updateMany({ where: { sessionId, revokedAt: null }, data: { revokedAt: new Date() } });
}

export async function revokeAllSessions(userId: string, reason: string, exceptSessionId?: string) {
  const where = { userId, revokedAt: null, ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}) };
  const sessions = await prisma.session.findMany({ where, select: { id: true } });
  if (sessions.length === 0) return 0;
  const ids = sessions.map((s) => s.id);
  await prisma.$transaction([
    prisma.session.updateMany({ where: { id: { in: ids } }, data: { revokedAt: new Date(), revokedReason: reason } }),
    prisma.refreshToken.updateMany({ where: { sessionId: { in: ids }, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);
  return ids.length;
}

// ---------------------------------------------------------------------------
// Password recovery
// ---------------------------------------------------------------------------

export async function forgotPassword(emailAddress: string, req?: Request) {
  const user = await prisma.user.findUnique({ where: { email: emailAddress } });
  if (!user || user.deletedAt || user.status !== "ACTIVE") {
    await burnPasswordCheck(emailAddress);
    return;
  }
  const token = randomToken();
  const code = randomCode();
  await prisma.$transaction([
    prisma.passwordResetToken.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } }),
    prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: sha256(token),
        codeHash: sha256(`${user.id}:${code}`),
        expiresAt: new Date(Date.now() + AUTH_LIMITS.resetTokenMinutes * 60_000),
      },
    }),
  ]);
  const { html, text } = renderEmail({
    heading: "Reset your password",
    paragraphs: [
      `Hi ${user.firstName},`,
      `Use this verification code in the Learnova app, or open the link below. Both expire in ${AUTH_LIMITS.resetTokenMinutes} minutes.`,
    ],
    code,
    action: { label: "Reset password", url: `${env.WEB_URL}/reset-password?token=${encodeURIComponent(token)}` },
  });
  await queueEmail({ to: user.email, subject: "Your Learnova password reset code", html, text });
  await audit({ actorId: user.id, action: "auth.password_reset_requested", entityType: "User", entityId: user.id, req });
}

async function findActiveReset(emailAddress: string) {
  const user = await prisma.user.findUnique({ where: { email: emailAddress }, select: { id: true } });
  if (!user) return null;
  const reset = await prisma.passwordResetToken.findFirst({
    where: { userId: user.id, usedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
  });
  return reset ? { user, reset } : null;
}

const invalidCode = () => new ApiError(400, "INVALID_CODE", "That code is incorrect or has expired.");

/** Exchange the 6-digit code for a one-time reset token. */
export async function verifyResetCode(emailAddress: string, code: string): Promise<string> {
  const found = await findActiveReset(emailAddress);
  if (!found) throw invalidCode();
  const { user, reset } = found;
  if (reset.attempts >= AUTH_LIMITS.resetCodeAttempts) {
    await prisma.passwordResetToken.update({ where: { id: reset.id }, data: { usedAt: new Date() } });
    throw invalidCode();
  }
  if (reset.codeHash !== sha256(`${user.id}:${code}`)) {
    await prisma.passwordResetToken.update({ where: { id: reset.id }, data: { attempts: { increment: 1 } } });
    throw invalidCode();
  }
  const token = randomToken();
  await prisma.passwordResetToken.update({ where: { id: reset.id }, data: { tokenHash: sha256(token), attempts: { increment: 1 } } });
  return token;
}

export async function resetPassword(input: { token?: string; email?: string; code?: string; password: string }, req?: Request) {
  let token = input.token;
  if (!token && input.email && input.code) token = await verifyResetCode(input.email, input.code);
  if (!token) throw invalidCode();

  const reset = await prisma.passwordResetToken.findUnique({ where: { tokenHash: sha256(token) } });
  if (!reset || reset.usedAt || reset.expiresAt < new Date()) {
    throw new ApiError(400, "INVALID_TOKEN", "This reset link has expired. Request a new one.");
  }
  const passwordHash = await hashPassword(input.password);
  await prisma.$transaction([
    prisma.user.update({
      where: { id: reset.userId },
      data: { passwordHash, passwordChangedAt: new Date(), failedLoginAttempts: 0, lockedUntil: null },
    }),
    prisma.passwordResetToken.update({ where: { id: reset.id }, data: { usedAt: new Date() } }),
  ]);
  await revokeAllSessions(reset.userId, "password_reset");
  await audit({ actorId: reset.userId, action: "auth.password_reset", entityType: "User", entityId: reset.userId, req });
}

export async function changePassword(userId: string, sessionId: string, current: string, next: string, signOutOthers: boolean, req?: Request) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (!(await verifyPassword(user.passwordHash, current))) {
    throw ApiError.validation({ fields: { currentPassword: "Your current password is incorrect" } });
  }
  await prisma.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(next), passwordChangedAt: new Date() } });
  if (signOutOthers) await revokeAllSessions(userId, "password_changed", sessionId);
  await audit({ actorId: userId, action: "auth.password_changed", entityType: "User", entityId: userId, req });
}

// ---------------------------------------------------------------------------
// Invitations and activation
// ---------------------------------------------------------------------------

export async function sendInvitation(userId: string, invitedById: string | null, db: Db = prisma) {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
  if (user.status !== "INVITED") throw ApiError.conflict("This account is already activated");
  const token = randomToken();
  await db.accountInvitation.updateMany({ where: { userId, acceptedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
  await db.accountInvitation.create({
    data: {
      userId,
      email: user.email,
      role: user.role,
      tokenHash: sha256(token),
      invitedById,
      expiresAt: new Date(Date.now() + AUTH_LIMITS.invitationDays * 86_400_000),
    },
  });
  const settings = await getSystemSettings();
  const { html, text } = renderEmail({
    heading: `Welcome to ${settings.institution.name}`,
    paragraphs: [
      `Hi ${user.firstName},`,
      `An ${ROLE_LABELS[user.role].toLowerCase()} account has been created for you on Learnova. Choose your password to activate it. This link expires in ${AUTH_LIMITS.invitationDays} days.`,
    ],
    action: { label: "Activate account", url: `${env.WEB_URL}/activate?token=${encodeURIComponent(token)}` },
  });
  await queueEmail({ to: user.email, subject: "Activate your Learnova account", html, text });
  return token;
}

async function findInvitation(token: string) {
  const invitation = await prisma.accountInvitation.findUnique({
    where: { tokenHash: sha256(token) },
    include: { user: { select: { id: true, firstName: true, lastName: true, email: true, role: true, status: true } } },
  });
  if (!invitation || invitation.revokedAt || invitation.acceptedAt || invitation.expiresAt < new Date() || invitation.user.status !== "INVITED") {
    throw new ApiError(400, "INVALID_INVITATION", "This invitation link is invalid or has expired. Ask your administrator for a new one.");
  }
  return invitation;
}

export async function describeInvitation(token: string) {
  const inv = await findInvitation(token);
  return { firstName: inv.user.firstName, lastName: inv.user.lastName, email: inv.user.email, role: inv.user.role, expiresAt: inv.expiresAt };
}

export async function activateAccount(token: string, password: string, req?: Request) {
  const inv = await findInvitation(token);
  const passwordHash = await hashPassword(password);
  await prisma.$transaction([
    prisma.user.update({
      where: { id: inv.userId },
      data: { passwordHash, status: "ACTIVE", emailVerifiedAt: new Date(), passwordChangedAt: new Date() },
    }),
    prisma.accountInvitation.update({ where: { id: inv.id }, data: { acceptedAt: new Date() } }),
  ]);
  await audit({ actorId: inv.userId, action: "auth.activated", entityType: "User", entityId: inv.userId, req });
  return { email: inv.user.email, role: inv.user.role };
}

// ---------------------------------------------------------------------------
// Email verification
// ---------------------------------------------------------------------------

export async function sendEmailVerification(userId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const token = randomToken();
  const code = randomCode();
  await prisma.emailVerificationToken.create({
    data: {
      userId,
      email: user.email,
      tokenHash: sha256(token),
      codeHash: sha256(`${userId}:${code}`),
      expiresAt: new Date(Date.now() + AUTH_LIMITS.emailVerificationHours * 3_600_000),
    },
  });
  const { html, text } = renderEmail({
    heading: "Verify your email address",
    paragraphs: [`Hi ${user.firstName},`, "Enter this code in Learnova, or open the link, to confirm your email address."],
    code,
    action: { label: "Verify email", url: `${env.WEB_URL}/verify-email?token=${encodeURIComponent(token)}` },
  });
  await queueEmail({ to: user.email, subject: "Verify your Learnova email", html, text });
}

export async function verifyEmail(input: { token?: string; code?: string }, userId?: string) {
  let row = null;
  if (input.token) {
    row = await prisma.emailVerificationToken.findUnique({ where: { tokenHash: sha256(input.token) } });
  } else if (input.code && userId) {
    row = await prisma.emailVerificationToken.findFirst({
      where: { userId, usedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
    });
    if (row && row.codeHash !== sha256(`${userId}:${input.code}`)) {
      await prisma.emailVerificationToken.update({ where: { id: row.id }, data: { attempts: { increment: 1 } } });
      throw invalidCode();
    }
  }
  if (!row || row.usedAt || row.expiresAt < new Date() || row.attempts >= AUTH_LIMITS.resetCodeAttempts) throw invalidCode();
  await prisma.$transaction([
    prisma.user.update({ where: { id: row.userId }, data: { emailVerifiedAt: new Date() } }),
    prisma.emailVerificationToken.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
  ]);
}

// ---------------------------------------------------------------------------
// Initial administrator
// ---------------------------------------------------------------------------

/**
 * Create the first administrator from ADMIN_EMAIL / ADMIN_BOOTSTRAP_PASSWORD
 * when no administrator exists yet. Does nothing afterwards.
 */
export async function bootstrapAdmin(): Promise<"created" | "exists" | "skipped"> {
  const existing = await prisma.user.count({ where: { role: "ADMIN", deletedAt: null } });
  if (existing > 0) return "exists";
  if (!env.ADMIN_EMAIL || !env.ADMIN_BOOTSTRAP_PASSWORD) {
    logger.warn("No administrator exists. Set ADMIN_EMAIL and ADMIN_BOOTSTRAP_PASSWORD to create one.");
    return "skipped";
  }
  const pw = env.ADMIN_BOOTSTRAP_PASSWORD;
  if (pw.length < 12 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) {
    throw new Error("ADMIN_BOOTSTRAP_PASSWORD must be at least 12 characters and contain letters and numbers");
  }
  const email = env.ADMIN_EMAIL.trim().toLowerCase();
  await prisma.user.create({
    data: {
      email,
      firstName: "Learnova",
      lastName: "Administrator",
      role: "ADMIN",
      status: "ACTIVE",
      emailVerifiedAt: new Date(),
      passwordHash: await hashPassword(pw),
      passwordChangedAt: new Date(),
      adminProfile: { create: { adminNumber: "ADM-0001", jobTitle: "System Administrator" } },
      setting: { create: { timezone: (await getSystemSettings()).academic.defaultTimezone } },
    },
  });
  await audit({ action: "auth.admin_bootstrapped", entityType: "User", metadata: { email } });
  logger.info({ email }, "initial administrator created — change the bootstrap password after first sign-in");
  return "created";
}
