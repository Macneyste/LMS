import { z } from "zod";
import { progressQuery } from "@learnova/validation";
import { prisma } from "../lib/prisma";
import { assertCourseAccess, assertStudentAccess, staffCourseScope, visibleCourseIds } from "../services/access.service";
import { achievementProgress } from "../services/achievements.service";
import { attendanceSummary } from "../services/attendance.service";
import { audit } from "../services/audit.service";
import { cohortPerformance, gpaFor, performanceSeries } from "../services/grades.service";
import { getStreak, overallProgress } from "../services/progress.service";
import type { AuthUser } from "../types/express";
import { addDaysToKey, dateFromKey, keyFromDate, todayKey } from "../utils/dates";
import { ApiError } from "../utils/http";
import { createRoutes } from "../utils/router";

/** Resolve whose records are being read; students always read their own. */
async function targetStudent(user: AuthUser, studentId?: string, required = true) {
  if (user.role === "STUDENT") return user.id;
  if (!studentId) {
    if (required) throw ApiError.validation({ fields: { studentId: "Choose a student" } });
    return null;
  }
  await assertStudentAccess(user, studentId);
  return studentId;
}

const r = createRoutes("/progress", "Progress");

r.get("/", { summary: "Overall progress, GPA, attendance and streak", query: progressQuery }, async ({ query, user }) => {
  const studentId = (await targetStudent(user, query.studentId))!;
  const scope = user.role === "STUDENT" ? undefined : await staffCourseScope(user);
  const [progress, gpa, attendance, streak] = await Promise.all([
    overallProgress(studentId, prisma, scope),
    gpaFor(studentId, prisma, scope),
    attendanceSummary({ studentId, ...(scope ? { liveClass: { courseId: { in: scope } } } : {}) }),
    getStreak(studentId),
  ]);
  return { progress, gpa: { gpa: gpa.gpa, scale: gpa.scale, label: gpa.label }, attendance, streak };
});

r.get("/courses", { summary: "Per-course lesson progress", query: progressQuery }, async ({ query, user }) => {
  const studentId = (await targetStudent(user, query.studentId))!;
  const enrollments = await prisma.enrollment.findMany({
    where: { studentId, status: { not: "DROPPED" }, ...(query.courseId ? { courseId: query.courseId } : {}) },
    orderBy: { enrolledAt: "asc" },
    select: {
      status: true,
      course: {
        select: {
          id: true,
          title: true,
          code: true,
          color: true,
          icon: true,
          teachers: { where: { isPrimary: true }, take: 1, select: { teacher: { select: { firstName: true, lastName: true, teacherProfile: { select: { title: true } } } } } },
          courseProgress: { where: { studentId } },
        },
      },
    },
  });
  // Teachers only see progress in their own courses.
  const visible = user.role === "TEACHER" ? new Set(await visibleCourseIds(user)) : null;
  return enrollments
    .filter((e) => !visible || visible.has(e.course.id))
    .map((e) => {
      const p = e.course.courseProgress[0];
      const t = e.course.teachers[0]?.teacher;
      return {
        courseId: e.course.id,
        title: e.course.title,
        code: e.course.code,
        color: e.course.color,
        icon: e.course.icon,
        teacherName: t ? (t.teacherProfile?.title ? `${t.teacherProfile.title} ${t.lastName}` : `${t.firstName} ${t.lastName}`) : null,
        enrollmentStatus: e.status,
        progress: p?.progressPercentage ?? 0,
        completedLessons: p?.completedLessons ?? 0,
        inProgressLessons: p?.inProgressLessons ?? 0,
        totalLessons: p?.totalLessons ?? 0,
        lastLessonId: p?.lastLessonId ?? null,
        lastActivityAt: p?.lastActivityAt ?? null,
      };
    });
});

r.get("/performance", { summary: "Monthly average score (a student, or the staff member's cohort)", query: progressQuery }, async ({ query, user }) => {
  const studentId = await targetStudent(user, query.studentId, false);
  if (studentId) return { scope: "student", series: await performanceSeries(studentId, query.months, user.timezone, prisma, user.role === "STUDENT" ? undefined : await staffCourseScope(user)) };
  if (query.courseId) await assertCourseAccess(user, query.courseId, "manage");
  const courseIds = query.courseId ? [query.courseId] : await visibleCourseIds(user);
  return { scope: "cohort", series: await cohortPerformance({ courseIds }, query.months, user.timezone) };
});

r.get("/streak", { summary: "Study streak with a daily activity heatmap", query: progressQuery.extend({ days: z.coerce.number().int().min(7).max(366).default(84) }) }, async ({ query, user }) => {
  const studentId = (await targetStudent(user, query.studentId))!;
  const streak = await getStreak(studentId);
  const today = todayKey(user.timezone);
  const since = addDaysToKey(today, -(query.days - 1));
  const rows = await prisma.learningActivity.groupBy({
    by: ["activityDate"],
    where: { studentId, activityDate: { gte: dateFromKey(since) } },
    _count: { _all: true },
    _sum: { minutes: true },
  });
  const byDay = new Map(rows.map((x) => [keyFromDate(x.activityDate), { count: x._count._all, minutes: x._sum.minutes ?? 0 }]));
  const days: { date: string; count: number; minutes: number }[] = [];
  for (let k = since; k <= today; k = addDaysToKey(k, 1)) days.push({ date: k, ...(byDay.get(k) ?? { count: 0, minutes: 0 }) });
  return { ...streak, days };
});

r.get("/activity", { summary: "Recent learning activity", query: progressQuery.extend({ limit: z.coerce.number().int().min(1).max(100).default(20) }) }, async ({ query, user }) => {
  const studentId = (await targetStudent(user, query.studentId))!;
  return prisma.learningActivity.findMany({
    where: { studentId, ...(query.courseId ? { courseId: query.courseId } : {}) },
    orderBy: { occurredAt: "desc" },
    take: query.limit,
    include: { course: { select: { id: true, title: true, code: true, color: true } }, lesson: { select: { id: true, title: true } } },
  });
});

export const progressRouter = r.router;

// ---------------------------------------------------------------------------
// Achievements
// ---------------------------------------------------------------------------

const a = createRoutes("/achievements", "Achievements");
const studentQuery = z.object({ studentId: z.uuid().optional() });

a.get("/", { summary: "Badge catalogue with progress towards each", query: studentQuery }, async ({ query, user }) => {
  if (user.role === "ADMIN" && !query.studentId) {
    const [catalogue, counts] = await Promise.all([
      prisma.achievement.findMany({ orderBy: { position: "asc" } }),
      prisma.studentAchievement.groupBy({ by: ["achievementId"], _count: { _all: true } }),
    ]);
    const by = new Map(counts.map((c) => [c.achievementId, c._count._all]));
    return { items: catalogue.map((x) => ({ ...x, awardedCount: by.get(x.id) ?? 0 })) };
  }
  const studentId = (await targetStudent(user, query.studentId))!;
  return achievementProgress(studentId);
});

a.get("/earned", { summary: "Badges the student has earned", query: studentQuery }, async ({ query, user }) => {
  const studentId = (await targetStudent(user, query.studentId))!;
  const rows = await prisma.studentAchievement.findMany({ where: { studentId }, orderBy: { earnedAt: "desc" }, include: { achievement: true } });
  return rows.map((x) => ({ ...x.achievement, earnedAt: x.earnedAt, celebratedAt: x.celebratedAt }));
});

/** The most recent badge the student has not seen celebrated yet. */
a.get("/celebration", { summary: "Next badge to celebrate", roles: ["STUDENT"] }, async ({ user }) => {
  const row = await prisma.studentAchievement.findFirst({ where: { studentId: user.id, celebratedAt: null }, orderBy: { earnedAt: "desc" }, include: { achievement: true } });
  if (!row) return { achievement: null };
  const [earnedCount, totalCount, points] = await Promise.all([
    prisma.studentAchievement.count({ where: { studentId: user.id } }),
    prisma.achievement.count({ where: { isActive: true } }),
    prisma.studentAchievement.findMany({ where: { studentId: user.id }, select: { achievement: { select: { points: true } } } }),
  ]);
  return {
    achievement: { ...row.achievement, earnedAt: row.earnedAt },
    earnedCount,
    totalCount,
    totalPoints: points.reduce((s, x) => s + x.achievement.points, 0),
  };
});

a.post("/:id/celebrate", { summary: "Mark a badge as celebrated", roles: ["STUDENT"], status: 200 }, async ({ params, user }) => {
  const row = await prisma.studentAchievement.findUnique({ where: { studentId_achievementId: { studentId: user.id, achievementId: params.id } } });
  if (!row) throw ApiError.notFound("Achievement");
  return prisma.studentAchievement.update({ where: { id: row.id }, data: { celebratedAt: row.celebratedAt ?? new Date() } });
});

a.patch(
  "/:id",
  {
    summary: "Edit a badge in the catalogue",
    roles: ["ADMIN"],
    body: z.object({
      title: z.string().trim().min(1).max(120),
      description: z.string().trim().min(1).max(240),
      threshold: z.number().positive().max(100_000),
      points: z.number().int().min(0).max(1000),
      isActive: z.boolean(),
    }).partial(),
  },
  async ({ params, body, user, req }) => {
    const updated = await prisma.achievement.update({ where: { id: params.id }, data: body });
    await audit({ actorId: user.id, action: "achievement.updated", entityType: "Achievement", entityId: params.id, metadata: { fields: Object.keys(body) }, req });
    return updated;
  },
);

export const achievementsRouter = a.router;
