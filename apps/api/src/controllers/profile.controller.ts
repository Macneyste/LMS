import { z } from "zod";
import { NOTIFICATION_TYPES } from "@learnova/constants";
import { auditLogQuery, profileUpdateSchema, searchQuery, systemSettingsSchema, userSettingsSchema } from "@learnova/validation";
import { prisma } from "../lib/prisma";
import { visibleCourseIds, teacherStudentIds } from "../services/access.service";
import { audit } from "../services/audit.service";
import { authUserSelect } from "../services/auth.service";
import { EMAIL_BY_DEFAULT } from "../services/notification.service";
import { refreshStreak } from "../services/progress.service";
import { serializeMe, userSummary, userSummarySelect } from "../services/serializers";
import { getSystemSettings, updateSystemSettings } from "../services/settings.service";
import type { AuthUser } from "../types/express";
import { dateFromKey, keyFromDate } from "../utils/dates";
import { ApiError } from "../utils/http";
import { createRoutes, page } from "../utils/router";

// ---------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------

const p = createRoutes("/profile", "Profile");

async function me(userId: string) {
  return serializeMe(await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: authUserSelect }));
}

p.get("/", { summary: "The signed-in user's profile" }, async ({ user }) => me(user.id));

/** Name, phone and biography only. Email, role and status are managed by administrators. */
p.patch("/", { summary: "Update your profile", body: profileUpdateSchema }, async ({ body, user, req }) => {
  const { biography, ...fields } = body;
  await prisma.user.update({ where: { id: user.id }, data: fields });
  if (biography !== undefined) {
    if (user.role !== "TEACHER") throw ApiError.validation({ fields: { biography: "Only teachers have a biography" } });
    await prisma.teacherProfile.update({ where: { userId: user.id }, data: { biography } });
  }
  await audit({ actorId: user.id, action: "profile.updated", entityType: "User", entityId: user.id, metadata: { fields: Object.keys(body) }, req });
  return me(user.id);
});

p.post("/avatar", { summary: "Use an uploaded image (purpose AVATAR) as your photo", body: z.object({ fileId: z.uuid() }), status: 200 }, async ({ body, user }) => {
  const file = await prisma.file.findUnique({ where: { id: body.fileId } });
  if (!file || file.ownerId !== user.id || file.purpose !== "AVATAR" || file.deletedAt || file.scanStatus === "INFECTED") {
    throw ApiError.validation({ fields: { fileId: "Upload a profile photo first" } });
  }
  await prisma.user.update({ where: { id: user.id }, data: { avatarUrl: `/api/v1/files/${file.id}/content` } });
  return me(user.id);
});

p.delete("/avatar", { summary: "Remove your photo" }, async ({ user }) => {
  await prisma.user.update({ where: { id: user.id }, data: { avatarUrl: null } });
  return undefined;
});

export const profileRouter = p.router;

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

const s = createRoutes("/settings", "Settings");

async function userSettings(userId: string) {
  const [setting, prefs] = await Promise.all([
    prisma.userSetting.findUnique({ where: { userId } }),
    prisma.notificationPreference.findMany({ where: { userId } }),
  ]);
  const byType = new Map(prefs.map((x) => [x.type, x]));
  return {
    timezone: setting?.timezone ?? "UTC",
    locale: setting?.locale ?? "en-IN",
    profileVisibility: setting?.profileVisibility ?? "COURSE",
    showEmail: setting?.showEmail ?? false,
    showOnlineStatus: setting?.showOnlineStatus ?? true,
    studyReminders: setting?.studyReminders ?? true,
    weeklyDigest: setting?.weeklyDigest ?? true,
    notificationPreferences: NOTIFICATION_TYPES.map((type) => {
      const pref = byType.get(type);
      return { type, inApp: pref?.inApp ?? true, email: pref?.email ?? EMAIL_BY_DEFAULT.has(type), push: pref?.push ?? true };
    }),
  };
}

s.get("/", { summary: "Your personal settings and notification preferences" }, async ({ user }) => userSettings(user.id));

s.patch("/", { summary: "Update your settings", body: userSettingsSchema }, async ({ body, user }) => {
  const { notificationPreferences, ...fields } = body;
  const before = await prisma.userSetting.findUnique({ where: { userId: user.id }, select: { timezone: true } });
  await prisma.userSetting.upsert({ where: { userId: user.id }, create: { userId: user.id, ...fields }, update: fields });
  if (notificationPreferences?.length) {
    await prisma.$transaction(
      notificationPreferences.map((pref) =>
        prisma.notificationPreference.upsert({
          where: { userId_type: { userId: user.id, type: pref.type } },
          create: { userId: user.id, ...pref },
          update: { inApp: pref.inApp, email: pref.email, push: pref.push },
        }),
      ),
    );
  }
  // Streak days are counted in the student's timezone.
  if (fields.timezone && fields.timezone !== before?.timezone && user.role === "STUDENT") await refreshStreak(user.id);
  return userSettings(user.id);
});

/** Settings every signed-in user needs to render grades and attendance correctly. */
s.get("/public", { summary: "Institution name, grading scale and attendance rules" }, async () => {
  const settings = await getSystemSettings();
  return { institution: settings.institution, grading: settings.grading, attendance: settings.attendance, academic: { currentTermName: settings.academic.currentTermName, weekStartsOn: settings.academic.weekStartsOn, defaultTimezone: settings.academic.defaultTimezone } };
});

s.get("/system", { summary: "System settings", roles: ["ADMIN"] }, async () => getSystemSettings());

s.patch("/system", { summary: "Update system settings", roles: ["ADMIN"], body: systemSettingsSchema }, async ({ body, user, req }) => {
  if (body.grading) {
    const sorted = [...body.grading.scale].sort((a, b) => b.minPoints - a.minPoints);
    if (new Set(sorted.map((b) => b.minPoints)).size !== sorted.length) throw ApiError.validation({ fields: { "grading.scale": "Each grade needs a different minimum" } });
    body.grading.scale = sorted;
  }
  const updated = await updateSystemSettings(body, user.id);
  await audit({ actorId: user.id, action: "settings.updated", entityType: "SystemSetting", metadata: { sections: Object.keys(body) }, req });
  return updated;
});

export const settingsRouter = s.router;

// ---------------------------------------------------------------------------
// Academic terms
// ---------------------------------------------------------------------------

const t = createRoutes("/academic-terms", "Settings");

const termSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    code: z.string().trim().toUpperCase().min(1).max(32).regex(/^[A-Z0-9-]+$/, "Letters, numbers and dashes only"),
    startDate: z.iso.date(),
    endDate: z.iso.date(),
    isCurrent: z.boolean().default(false),
  })
  .refine((v) => v.endDate > v.startDate, { message: "End date must be after the start date", path: ["endDate"] });

const serializeTerm = (term: { startDate: Date; endDate: Date } & Record<string, unknown>) => ({ ...term, startDate: keyFromDate(term.startDate), endDate: keyFromDate(term.endDate) });

t.get("/", { summary: "Academic terms" }, async () => (await prisma.academicTerm.findMany({ orderBy: { startDate: "desc" } })).map(serializeTerm));

t.post("/", { summary: "Create an academic term", roles: ["ADMIN"], body: termSchema }, async ({ body, user, req }) => {
  const term = await prisma.$transaction(async (tx) => {
    if (body.isCurrent) await tx.academicTerm.updateMany({ where: { isCurrent: true }, data: { isCurrent: false } });
    return tx.academicTerm.create({ data: { ...body, startDate: dateFromKey(body.startDate), endDate: dateFromKey(body.endDate) } });
  });
  await audit({ actorId: user.id, action: "term.created", entityType: "AcademicTerm", entityId: term.id, req });
  return serializeTerm(term);
});

t.patch(
  "/:id",
  {
    summary: "Update an academic term",
    roles: ["ADMIN"],
    body: z.object({ name: z.string().trim().min(1).max(120), startDate: z.iso.date(), endDate: z.iso.date(), isCurrent: z.boolean() }).partial(),
  },
  async ({ params, body, user, req }) => {
    const term = await prisma.$transaction(async (tx) => {
      const current = await tx.academicTerm.findUnique({ where: { id: params.id } });
      if (!current) throw ApiError.notFound("Term");
      const start = body.startDate ? dateFromKey(body.startDate) : current.startDate;
      const end = body.endDate ? dateFromKey(body.endDate) : current.endDate;
      if (end <= start) throw ApiError.validation({ fields: { endDate: "End date must be after the start date" } });
      if (body.isCurrent) await tx.academicTerm.updateMany({ where: { isCurrent: true, id: { not: params.id } }, data: { isCurrent: false } });
      return tx.academicTerm.update({ where: { id: params.id }, data: { name: body.name, isCurrent: body.isCurrent, startDate: start, endDate: end } });
    });
    await audit({ actorId: user.id, action: "term.updated", entityType: "AcademicTerm", entityId: term.id, req });
    return serializeTerm(term);
  },
);

export const termsRouter = t.router;

// ---------------------------------------------------------------------------
// Audit log
// ---------------------------------------------------------------------------

const al = createRoutes("/audit-logs", "Settings");

al.get("/", { summary: "Security and change audit log", roles: ["ADMIN"], query: auditLogQuery }, async ({ query }) => {
  const where = {
    ...(query.action ? { action: { startsWith: query.action } } : {}),
    ...(query.actorId ? { actorId: query.actorId } : {}),
    ...(query.entityType ? { entityType: query.entityType } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (query.page - 1) * query.pageSize, take: query.pageSize, include: { actor: { select: userSummarySelect } } }),
    prisma.auditLog.count({ where }),
  ]);
  return page(rows.map((r) => ({ ...r, actor: r.actor ? userSummary(r.actor) : null })), total, query);
});

export const auditLogsRouter = al.router;

// ---------------------------------------------------------------------------
// Global search
// ---------------------------------------------------------------------------

const sr = createRoutes("/search", "Search");

sr.get("/", { summary: "Search people, courses, assignments and resources you can see", query: searchQuery }, async ({ query, user }) => {
  const q = query.q;
  const contains = { contains: q, mode: "insensitive" as const };
  const ids = await visibleCourseIds(user);
  const courseScope = ids ? { id: { in: ids } } : {};
  const people = await peopleScope(user);
  const [courses, assignments, resources, users] = await Promise.all([
    prisma.course.findMany({ where: { AND: [courseScope, user.role === "STUDENT" ? { status: { not: "DRAFT" } } : {}, { OR: [{ title: contains }, { code: contains }] }] }, take: query.limit, select: { id: true, title: true, code: true, color: true, icon: true } }),
    prisma.assignment.findMany({
      where: { AND: [ids ? { courseId: { in: ids } } : {}, user.role === "STUDENT" ? { status: { not: "DRAFT" } } : {}, { title: contains }] },
      take: query.limit,
      orderBy: { dueDate: "desc" },
      select: { id: true, title: true, dueDate: true, course: { select: { title: true, code: true } } },
    }),
    prisma.resource.findMany({ where: { AND: [ids ? { OR: [{ courseId: { in: ids } }, { courseId: null }] } : {}, { title: contains }] }, take: query.limit, select: { id: true, title: true, type: true } }),
    people
      ? prisma.user.findMany({ where: { AND: [people, { deletedAt: null }, { OR: [{ firstName: contains }, { lastName: contains }, { email: contains }] }] }, take: query.limit, select: userSummarySelect })
      : Promise.resolve([]),
  ]);
  return { courses, assignments, resources, people: users.map(userSummary) };
});

/** Admins search everyone; teachers their students and colleagues; students their teachers. */
async function peopleScope(user: AuthUser) {
  if (user.role === "ADMIN") return {};
  if (user.role === "TEACHER") return { OR: [{ id: { in: await teacherStudentIds(user.id) } }, { role: "TEACHER" as const }] };
  const ids = await visibleCourseIds(user);
  return { role: "TEACHER" as const, teaching: { some: { courseId: { in: ids ?? [] } } } };
}

export const searchRouter = sr.router;
