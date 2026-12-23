import { goalProgress, SOCKET_EVENTS } from "@learnova/constants";
import { studyGoalSchema, studyGoalUpdateSchema, studyPlanListQuery, studyPlanSchema, studyPlanUpdateSchema } from "@learnova/validation";
import { z } from "zod";
import type { Prisma } from "../generated/prisma/client";
import { prisma } from "../lib/prisma";
import { realtime } from "../lib/realtime";
import { studentCourseIds } from "../services/access.service";
import { recordActivity } from "../services/progress.service";
import type { AuthUser } from "../types/express";
import { dateFromKey, dayRange, keyFromDate, parseBoundary, todayKey } from "../utils/dates";
import { ApiError } from "../utils/http";
import { createRoutes } from "../utils/router";

/**
 * Study planner and goals belong to the student who created them; nobody else
 * can read or change them through these routes.
 */

const courseSelect = { id: true, title: true, code: true, color: true, icon: true } as const;

async function assertOwnCourse(user: AuthUser, courseId: string | null | undefined) {
  if (!courseId) return;
  if (!(await studentCourseIds(user.id)).includes(courseId)) throw ApiError.validation({ fields: { courseId: "Choose one of your courses" } });
}

async function newlyEarned(studentId: string) {
  const { evaluateAchievements } = await import("../services/achievements.service");
  const earned = await evaluateAchievements(studentId);
  return earned.map((a) => ({ id: a.id, key: a.key, title: a.title, description: a.description, icon: a.icon, color: a.color }));
}

// ---------------------------------------------------------------------------
// Study plans
// ---------------------------------------------------------------------------

const p = createRoutes("/study-plans", "Study planner");

async function loadPlan(user: AuthUser, id: string) {
  const plan = await prisma.studyPlan.findUnique({ where: { id }, include: { course: { select: courseSelect } } });
  if (!plan || plan.studentId !== user.id) throw ApiError.notFound("Study plan");
  return plan;
}

p.get("/", { summary: "Study plans, with the day's live classes merged in when `date` is given", roles: ["STUDENT"], query: studyPlanListQuery }, async ({ query, user }) => {
  const tz = user.timezone;
  const range = query.date ? dayRange(query.date, tz) : { start: parseBoundary(query.from, tz), end: parseBoundary(query.to, tz, true) };
  const where: Prisma.StudyPlanWhereInput = {
    studentId: user.id,
    ...(query.status ? { status: query.status } : {}),
    ...(range.start || range.end ? { startsAt: { gte: range.start, lt: range.end } } : {}),
  };
  const plans = await prisma.studyPlan.findMany({
    where,
    orderBy: { startsAt: "asc" },
    include: { course: { select: courseSelect }, liveClass: { select: { id: true, status: true } } },
    take: 500,
  });
  const items = plans.map((plan) => ({ ...plan, source: "plan" as const }));
  if (!query.date) return items;

  // Day view: show today's live classes that the student has not already planned.
  const planned = new Set(plans.map((x) => x.liveClassId).filter(Boolean));
  const classes = await prisma.liveClass.findMany({
    where: { courseId: { in: await studentCourseIds(user.id, prisma, true) }, status: { not: "CANCELLED" }, startTime: { gte: range.start, lt: range.end } },
    orderBy: { startTime: "asc" },
    include: { course: { select: courseSelect } },
  });
  const virtual = classes
    .filter((c) => !planned.has(c.id))
    .map((c) => ({
      id: `class-${c.id}`,
      source: "liveClass" as const,
      title: c.title,
      kind: "CLASS" as const,
      status: c.status === "COMPLETED" ? ("COMPLETED" as const) : ("PLANNED" as const),
      startsAt: c.startTime,
      endsAt: c.endTime,
      course: c.course,
      courseId: c.courseId,
      liveClassId: c.id,
      liveClass: { id: c.id, status: c.status },
      notes: null,
      reminderMinutes: null,
      completedAt: c.endedAt,
    }));
  return [...items, ...virtual].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
});

p.get("/summary", { summary: "Planner summary for the week", roles: ["STUDENT"], query: z.object({ date: z.iso.date().optional() }) }, async ({ query, user }) => {
  const tz = user.timezone;
  const key = query.date ?? todayKey(tz);
  const day = dayRange(key, tz);
  const weekStart = new Date(day.start.getTime() - 6 * 86400000);
  const plans = await prisma.studyPlan.findMany({ where: { studentId: user.id, startsAt: { gte: weekStart, lt: day.end } }, select: { status: true, startsAt: true, endsAt: true, kind: true } });
  const study = plans.filter((x) => x.kind !== "BREAK");
  const minutes = (list: typeof plans) => Math.round(list.reduce((s, x) => s + (x.endsAt.getTime() - x.startsAt.getTime()) / 60000, 0));
  const completed = study.filter((x) => x.status === "COMPLETED");
  return {
    date: key,
    plannedSessions: study.length,
    completedSessions: completed.length,
    plannedMinutes: minutes(study),
    completedMinutes: minutes(completed),
    completionRate: study.length ? Math.round((completed.length / study.length) * 100) : 0,
  };
});

p.post("/", { summary: "Add a study session", roles: ["STUDENT"], body: studyPlanSchema }, async ({ body, user }) => {
  await assertOwnCourse(user, body.courseId);
  let courseId = body.courseId ?? null;
  if (body.liveClassId) {
    const c = await prisma.liveClass.findUnique({ where: { id: body.liveClassId }, select: { courseId: true } });
    if (!c) throw ApiError.validation({ fields: { liveClassId: "Class not found" } });
    await assertOwnCourse(user, c.courseId);
    courseId ??= c.courseId;
  }
  const plan = await prisma.studyPlan.create({
    data: {
      studentId: user.id,
      courseId,
      liveClassId: body.liveClassId ?? null,
      title: body.title,
      notes: body.notes,
      kind: body.liveClassId ? "CLASS" : body.kind,
      startsAt: new Date(body.startsAt),
      endsAt: new Date(body.endsAt),
      reminderMinutes: body.reminderMinutes ?? null,
    },
    include: { course: { select: courseSelect } },
  });
  realtime.toUser(user.id, SOCKET_EVENTS.SCHEDULE_UPDATED, { studyPlanId: plan.id });
  return plan;
});

p.get("/:id", { summary: "A study session", roles: ["STUDENT"] }, async ({ params, user }) => loadPlan(user, params.id));

p.patch("/:id", { summary: "Edit, reschedule or mark a study session", roles: ["STUDENT"], body: studyPlanUpdateSchema }, async ({ params, body, user }) => {
  const plan = await loadPlan(user, params.id);
  if (body.courseId !== undefined) await assertOwnCourse(user, body.courseId);
  const startsAt = body.startsAt ? new Date(body.startsAt) : plan.startsAt;
  const endsAt = body.endsAt ? new Date(body.endsAt) : plan.endsAt;
  if (endsAt <= startsAt) throw ApiError.validation({ fields: { endsAt: "End time must be after the start time" } });
  const completing = body.status === "COMPLETED" && plan.status !== "COMPLETED";
  const updated = await prisma.studyPlan.update({
    where: { id: plan.id },
    data: {
      ...body,
      startsAt,
      endsAt,
      ...(body.startsAt || body.reminderMinutes !== undefined ? { reminderSentAt: null } : {}),
      ...(body.status ? { completedAt: body.status === "COMPLETED" ? (plan.completedAt ?? new Date()) : null } : {}),
    },
    include: { course: { select: courseSelect } },
  });
  let achievements: Awaited<ReturnType<typeof newlyEarned>> = [];
  if (completing) {
    await recordActivity(user.id, "STUDY_PLAN_COMPLETED", { courseId: plan.courseId, referenceId: plan.id, minutes: (endsAt.getTime() - startsAt.getTime()) / 60000 });
    achievements = await newlyEarned(user.id);
    realtime.toUser(user.id, SOCKET_EVENTS.PROGRESS_UPDATED, { studyPlanId: plan.id });
  }
  realtime.toUser(user.id, SOCKET_EVENTS.SCHEDULE_UPDATED, { studyPlanId: plan.id });
  return { ...updated, achievements };
});

p.post("/:id/complete", { summary: "Mark a study session complete", roles: ["STUDENT"], status: 200 }, async ({ params, user }) => {
  const plan = await loadPlan(user, params.id);
  if (plan.status === "COMPLETED") return { ...plan, achievements: [] };
  const updated = await prisma.studyPlan.update({ where: { id: plan.id }, data: { status: "COMPLETED", completedAt: new Date() }, include: { course: { select: courseSelect } } });
  await recordActivity(user.id, "STUDY_PLAN_COMPLETED", { courseId: plan.courseId, referenceId: plan.id, minutes: (plan.endsAt.getTime() - plan.startsAt.getTime()) / 60000 });
  const achievements = await newlyEarned(user.id);
  realtime.toUser(user.id, SOCKET_EVENTS.PROGRESS_UPDATED, { studyPlanId: plan.id });
  realtime.toUser(user.id, SOCKET_EVENTS.SCHEDULE_UPDATED, { studyPlanId: plan.id });
  return { ...updated, achievements };
});

p.delete("/:id", { summary: "Delete a study session", roles: ["STUDENT"] }, async ({ params, user }) => {
  const plan = await loadPlan(user, params.id);
  await prisma.studyPlan.delete({ where: { id: plan.id } });
  realtime.toUser(user.id, SOCKET_EVENTS.SCHEDULE_UPDATED, { studyPlanId: plan.id, deleted: true });
  return undefined;
});

export const studyPlansRouter = p.router;

// ---------------------------------------------------------------------------
// Study goals
// ---------------------------------------------------------------------------

const g = createRoutes("/study-goals", "Study planner");

type GoalRow = Prisma.StudyGoalGetPayload<{ include: { course: { select: typeof courseSelect } } }>;

const serializeGoal = (goal: GoalRow) => ({
  ...goal,
  targetDate: goal.targetDate ? keyFromDate(goal.targetDate) : null,
  progress: goalProgress(goal.currentValue, goal.targetValue),
});

async function loadGoal(user: AuthUser, id: string) {
  const goal = await prisma.studyGoal.findUnique({ where: { id }, include: { course: { select: courseSelect } } });
  if (!goal || goal.studentId !== user.id) throw ApiError.notFound("Goal");
  return goal;
}

g.get("/", { summary: "The student's goals", roles: ["STUDENT"], query: z.object({ status: z.enum(["ACTIVE", "COMPLETED", "ARCHIVED"]).optional() }) }, async ({ query, user }) => {
  const rows = await prisma.studyGoal.findMany({
    where: { studentId: user.id, ...(query.status ? { status: query.status } : { status: { not: "ARCHIVED" } }) },
    orderBy: [{ status: "asc" }, { targetDate: "asc" }, { createdAt: "desc" }],
    include: { course: { select: courseSelect } },
  });
  return rows.map(serializeGoal);
});

g.post("/", { summary: "Create a goal", roles: ["STUDENT"], body: studyGoalSchema }, async ({ body, user }) => {
  await assertOwnCourse(user, body.courseId);
  const done = body.currentValue >= body.targetValue;
  const goal = await prisma.studyGoal.create({
    data: {
      studentId: user.id,
      title: body.title,
      description: body.description,
      courseId: body.courseId ?? null,
      unit: body.unit,
      targetValue: body.targetValue,
      currentValue: body.currentValue,
      targetDate: body.targetDate ? dateFromKey(body.targetDate) : null,
      status: done ? "COMPLETED" : "ACTIVE",
      completedAt: done ? new Date() : null,
    },
    include: { course: { select: courseSelect } },
  });
  return serializeGoal(goal);
});

/**
 * Updating progress past the target completes the goal. The response carries
 * `celebrate: true` and any badges just earned, so clients can open the
 * achievement celebration screen.
 */
g.patch("/:id", { summary: "Update a goal or its progress", roles: ["STUDENT"], body: studyGoalUpdateSchema }, async ({ params, body, user }) => {
  const goal = await loadGoal(user, params.id);
  if (body.courseId !== undefined) await assertOwnCourse(user, body.courseId);
  const target = body.targetValue ?? goal.targetValue;
  const current = body.currentValue ?? goal.currentValue;
  const reached = current >= target;
  const status = body.status ?? (goal.status === "ARCHIVED" ? "ARCHIVED" : reached ? "COMPLETED" : "ACTIVE");
  const completing = status === "COMPLETED" && goal.status !== "COMPLETED";
  const updated = await prisma.studyGoal.update({
    where: { id: goal.id },
    data: {
      ...body,
      targetDate: body.targetDate === undefined ? undefined : body.targetDate ? dateFromKey(body.targetDate) : null,
      status,
      completedAt: status === "COMPLETED" ? (goal.completedAt ?? new Date()) : null,
    },
    include: { course: { select: courseSelect } },
  });
  let achievements: Awaited<ReturnType<typeof newlyEarned>> = [];
  if (body.currentValue !== undefined && body.currentValue !== goal.currentValue) {
    await recordActivity(user.id, "GOAL_PROGRESS", { courseId: goal.courseId, referenceId: goal.id, metadata: { from: goal.currentValue, to: current, completed: completing } });
  }
  if (completing) {
    achievements = await newlyEarned(user.id);
    realtime.toUser(user.id, SOCKET_EVENTS.PROGRESS_UPDATED, { goalId: goal.id, completed: true });
  }
  return { ...serializeGoal(updated), celebrate: completing, achievements };
});

g.delete("/:id", { summary: "Delete a goal", roles: ["STUDENT"] }, async ({ params, user }) => {
  const goal = await loadGoal(user, params.id);
  await prisma.studyGoal.delete({ where: { id: goal.id } });
  return undefined;
});

export const studyGoalsRouter = g.router;
