import { computeStreak, percentage, SOCKET_EVENTS } from "@learnova/constants";
import type { LearningActivityType } from "../generated/prisma/enums";
import type { LessonProgressInput } from "@learnova/validation";
import { prisma, type Db } from "../lib/prisma";
import { realtime } from "../lib/realtime";
import { addDaysToKey, dateFromKey, dayKey, keyFromDate, todayKey } from "../utils/dates";
import { ApiError } from "../utils/http";

/**
 * Learning progress calculations.
 *
 * Course progress = completed required lessons ÷ required lessons × 100,
 * counting only published lessons in published modules.
 *
 * Overall progress is lesson-weighted: every required lesson in every
 * enrolled (not dropped) course counts equally. Larger courses therefore
 * weigh more, and the completed / in-progress / not-started split always
 * adds up to 100 %.
 */

/** Lessons that count towards progress. */
export const countedLesson = { published: true, isRequired: true, module: { published: true } } as const;

/** Auto-complete a video lesson once this share has been watched. */
const AUTO_COMPLETE_PCT = 95;

async function userTimezone(userId: string, db: Db): Promise<string> {
  const s = await db.userSetting.findUnique({ where: { userId }, select: { timezone: true } });
  return s?.timezone ?? "UTC";
}

export async function recalculateCourseProgress(studentId: string, courseId: string, db: Db = prisma) {
  const lessons = await db.lesson.findMany({
    where: { ...countedLesson, module: { ...countedLesson.module, courseId } },
    select: { id: true, progress: { where: { studentId }, select: { completed: true, progressPercentage: true, updatedAt: true } } },
  });
  const total = lessons.length;
  let completed = 0;
  let inProgress = 0;
  let lastLessonId: string | null = null;
  let lastActivityAt: Date | null = null;
  for (const l of lessons) {
    const p = l.progress[0];
    if (!p) continue;
    if (p.completed) completed++;
    else if (p.progressPercentage > 0) inProgress++;
    if (!lastActivityAt || p.updatedAt > lastActivityAt) {
      lastActivityAt = p.updatedAt;
      lastLessonId = l.id;
    }
  }
  const progressPercentage = percentage(completed, total) ?? 0;
  const data = { totalLessons: total, completedLessons: completed, inProgressLessons: inProgress, progressPercentage, lastLessonId, lastActivityAt };
  return db.courseProgress.upsert({
    where: { studentId_courseId: { studentId, courseId } },
    create: { studentId, courseId, ...data },
    update: data,
  });
}

/** Recalculate for every enrolled student (after lessons are added, removed or published). */
export async function recalculateCourseForAll(courseId: string, db: Db = prisma) {
  const enrollments = await db.enrollment.findMany({ where: { courseId, status: { not: "DROPPED" } }, select: { studentId: true } });
  for (const e of enrollments) await recalculateCourseProgress(e.studentId, courseId, db);
  realtime.toCourse(courseId, SOCKET_EVENTS.PROGRESS_UPDATED, { courseId });
}

export interface OverallProgress {
  overall: number;
  completed: number;
  inProgress: number;
  notStarted: number;
  totalLessons: number;
  completedLessons: number;
  inProgressLessons: number;
}

export async function overallProgress(studentId: string, db: Db = prisma, courseIds?: string[]): Promise<OverallProgress> {
  const rows = await db.courseProgress.findMany({
    where: { studentId, course: { enrollments: { some: { studentId, status: { not: "DROPPED" } } } }, ...(courseIds ? { courseId: { in: courseIds } } : {}) },
    select: { totalLessons: true, completedLessons: true, inProgressLessons: true },
  });
  const total = rows.reduce((s, r) => s + r.totalLessons, 0);
  const done = rows.reduce((s, r) => s + r.completedLessons, 0);
  const active = rows.reduce((s, r) => s + r.inProgressLessons, 0);
  const completed = percentage(done, total) ?? 0;
  const inProgress = percentage(active, total) ?? 0;
  return {
    overall: completed,
    completed,
    inProgress,
    notStarted: total === 0 ? 0 : Math.max(0, 100 - completed - inProgress),
    totalLessons: total,
    completedLessons: done,
    inProgressLessons: active,
  };
}

// ---------------------------------------------------------------------------
// Learning activity and streaks
// ---------------------------------------------------------------------------

export async function refreshStreak(studentId: string, db: Db = prisma) {
  const tz = await userTimezone(studentId, db);
  const today = todayKey(tz);
  const since = dateFromKey(addDaysToKey(today, -400));
  const rows = await db.learningActivity.findMany({
    where: { studentId, activityDate: { gte: since } },
    select: { activityDate: true },
    distinct: ["activityDate"],
  });
  const s = computeStreak(rows.map((r) => keyFromDate(r.activityDate)), today);
  const existing = await db.studyStreak.findUnique({ where: { studentId } });
  const longest = Math.max(existing?.longestStreak ?? 0, s.longest, s.current);
  const data = { currentStreak: s.current, longestStreak: longest, lastActivityDate: s.lastActivityDate ? dateFromKey(s.lastActivityDate) : null };
  return db.studyStreak.upsert({ where: { studentId }, create: { studentId, ...data }, update: data });
}

/** Current streak, treating a lapsed cached value as broken. */
export async function getStreak(studentId: string, db: Db = prisma) {
  const tz = await userTimezone(studentId, db);
  const row = await db.studyStreak.findUnique({ where: { studentId } });
  if (!row) return { currentStreak: 0, longestStreak: 0, lastActivityDate: null as string | null, activeToday: false };
  const today = todayKey(tz);
  const last = row.lastActivityDate ? keyFromDate(row.lastActivityDate) : null;
  const alive = last !== null && last >= addDaysToKey(today, -1);
  return { currentStreak: alive ? row.currentStreak : 0, longestStreak: row.longestStreak, lastActivityDate: last, activeToday: last === today };
}

export async function recordActivity(
  studentId: string,
  type: LearningActivityType,
  opts: { courseId?: string | null; lessonId?: string | null; referenceId?: string | null; minutes?: number; occurredAt?: Date; metadata?: object },
  db: Db = prisma,
) {
  const tz = await userTimezone(studentId, db);
  const occurredAt = opts.occurredAt ?? new Date();
  await db.learningActivity.create({
    data: {
      studentId,
      type,
      courseId: opts.courseId ?? null,
      lessonId: opts.lessonId ?? null,
      referenceId: opts.referenceId ?? null,
      minutes: Math.max(0, Math.round(opts.minutes ?? 0)),
      occurredAt,
      activityDate: dateFromKey(dayKey(occurredAt, tz)),
      metadata: opts.metadata,
    },
  });
  return refreshStreak(studentId, db);
}

// ---------------------------------------------------------------------------
// Lesson progress
// ---------------------------------------------------------------------------

async function loadLessonForStudent(studentId: string, lessonId: string) {
  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    select: { id: true, duration: true, published: true, module: { select: { published: true, courseId: true, course: { select: { status: true } } } } },
  });
  if (!lesson) throw ApiError.notFound("Lesson");
  const enrolled = await prisma.enrollment.findUnique({
    where: { studentId_courseId: { studentId, courseId: lesson.module.courseId } },
    select: { status: true },
  });
  if (!enrolled || enrolled.status === "DROPPED" || lesson.module.course.status === "DRAFT") throw ApiError.forbidden("You are not enrolled in this course");
  if (!lesson.published || !lesson.module.published) throw ApiError.notFound("Lesson");
  return lesson;
}

async function afterLessonChange(studentId: string, courseId: string, lessonId: string, completedNow: boolean) {
  const course = await recalculateCourseProgress(studentId, courseId);
  const payload = { studentId, courseId, lessonId, progressPercentage: course.progressPercentage };
  realtime.toUser(studentId, SOCKET_EVENTS.PROGRESS_UPDATED, payload);
  const teachers = await prisma.courseTeacher.findMany({ where: { courseId }, select: { teacherId: true } });
  realtime.toUsers(teachers.map((t) => t.teacherId), SOCKET_EVENTS.PROGRESS_UPDATED, payload);
  if (completedNow) {
    realtime.toUser(studentId, SOCKET_EVENTS.LESSON_COMPLETED, payload);
    realtime.toUsers(teachers.map((t) => t.teacherId), SOCKET_EVENTS.LESSON_COMPLETED, payload);
    const { evaluateAchievements } = await import("./achievements.service");
    await evaluateAchievements(studentId);
  }
  return course;
}

export async function saveLessonProgress(studentId: string, lessonId: string, input: LessonProgressInput) {
  const lesson = await loadLessonForStudent(studentId, lessonId);
  const duration = input.duration && input.duration > 0 ? input.duration : lesson.duration;
  const existing = await prisma.lessonProgress.findUnique({ where: { studentId_lessonId: { studentId, lessonId } } });

  const watched = Math.min((existing?.watchedDuration ?? 0) + Math.round(input.watchedSeconds), duration > 0 ? duration : Number.MAX_SAFE_INTEGER);
  const computed =
    input.progressPercentage ?? (duration > 0 ? Math.round((Math.max(input.position, watched) / duration) * 100) : existing?.progressPercentage ?? 0);
  const pct = Math.min(100, Math.max(existing?.progressPercentage ?? 0, computed));
  const completedNow = !existing?.completed && pct >= AUTO_COMPLETE_PCT;

  const row = await prisma.lessonProgress.upsert({
    where: { studentId_lessonId: { studentId, lessonId } },
    create: {
      studentId,
      lessonId,
      watchedDuration: watched,
      lastPosition: Math.round(input.position),
      progressPercentage: completedNow ? 100 : pct,
      completed: completedNow,
      completedAt: completedNow ? new Date() : null,
    },
    update: {
      watchedDuration: watched,
      lastPosition: Math.round(input.position),
      progressPercentage: completedNow ? 100 : pct,
      ...(completedNow ? { completed: true, completedAt: new Date() } : {}),
    },
  });

  // One progress activity per lesson per day keeps the activity log compact.
  const tz = await userTimezone(studentId, prisma);
  const today = dateFromKey(todayKey(tz));
  const already = await prisma.learningActivity.count({ where: { studentId, lessonId, type: "LESSON_PROGRESS", activityDate: today } });
  if (!already) await recordActivity(studentId, "LESSON_PROGRESS", { courseId: lesson.module.courseId, lessonId, minutes: input.watchedSeconds / 60 });
  if (completedNow) await recordActivity(studentId, "LESSON_COMPLETED", { courseId: lesson.module.courseId, lessonId });

  const course = await afterLessonChange(studentId, lesson.module.courseId, lessonId, completedNow);
  return { lesson: row, course };
}

export async function completeLesson(studentId: string, lessonId: string) {
  const lesson = await loadLessonForStudent(studentId, lessonId);
  const existing = await prisma.lessonProgress.findUnique({ where: { studentId_lessonId: { studentId, lessonId } } });
  if (existing?.completed) {
    const course = await recalculateCourseProgress(studentId, lesson.module.courseId);
    return { lesson: existing, course };
  }
  const row = await prisma.lessonProgress.upsert({
    where: { studentId_lessonId: { studentId, lessonId } },
    create: { studentId, lessonId, progressPercentage: 100, completed: true, completedAt: new Date(), lastPosition: lesson.duration, watchedDuration: lesson.duration },
    update: { progressPercentage: 100, completed: true, completedAt: new Date() },
  });
  await recordActivity(studentId, "LESSON_COMPLETED", { courseId: lesson.module.courseId, lessonId });
  const course = await afterLessonChange(studentId, lesson.module.courseId, lessonId, true);
  return { lesson: row, course };
}
