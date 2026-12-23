import { SOCKET_EVENTS, type AchievementCriteria } from "@learnova/constants";
import { prisma, type Db } from "../lib/prisma";
import { realtime } from "../lib/realtime";
import { tzOffsetMinutes } from "../utils/dates";
import { notify } from "./notification.service";

/**
 * Achievements are evaluated from verified learning records only (lesson
 * progress, attendance recorded by teachers, published grades, submissions,
 * study plans and goals). Each achievement is awarded at most once
 * (unique student + achievement).
 */

export type Metrics = Record<AchievementCriteria, number>;

/** Local hour of `date` in `timeZone`. */
function localHour(date: Date, timeZone: string) {
  const local = new Date(date.getTime() + tzOffsetMinutes(date, timeZone) * 60_000);
  return local.getUTCHours();
}

export async function achievementMetrics(studentId: string, db: Db = prisma): Promise<Metrics> {
  const tz = (await db.userSetting.findUnique({ where: { userId: studentId }, select: { timezone: true } }))?.timezone ?? "UTC";

  const [streak, attended, submissions, lessons, courseRows, goals, grades, plans, messages] = await Promise.all([
    db.studyStreak.findUnique({ where: { studentId } }),
    db.attendance.findMany({
      where: { studentId, status: { in: ["PRESENT", "LATE"] } },
      select: { liveClass: { select: { startTime: true } } },
    }),
    db.submission.findMany({
      where: { studentId, status: { not: "DRAFT" } },
      select: { submittedAt: true, assignment: { select: { dueDate: true } } },
    }),
    db.lessonProgress.count({ where: { studentId, completed: true } }),
    db.courseProgress.findMany({
      where: { studentId, totalLessons: { gt: 0 }, course: { enrollments: { some: { studentId, status: { not: "DROPPED" } } } } },
      select: { totalLessons: true, completedLessons: true },
    }),
    db.studyGoal.count({ where: { studentId, status: "COMPLETED" } }),
    db.grade.findMany({ where: { submission: { studentId }, publishedAt: { not: null } }, select: { percentage: true } }),
    db.studyPlan.count({ where: { studentId, status: "COMPLETED" } }),
    db.message.count({ where: { senderId: studentId, deletedAt: null } }),
  ]);

  const DAY = 86_400_000;
  const early = submissions.filter((s) => s.submittedAt && s.submittedAt.getTime() <= s.assignment.dueDate.getTime() - DAY).length;
  const avg = grades.length >= 3 ? grades.reduce((s, g) => s + g.percentage, 0) / grades.length : 0;

  return {
    STREAK_DAYS: Math.max(streak?.currentStreak ?? 0, streak?.longestStreak ?? 0),
    EARLY_CLASSES: attended.filter((a) => localHour(a.liveClass.startTime, tz) < 9).length,
    EARLY_SUBMISSIONS: early,
    CLASSES_ATTENDED: attended.length,
    LESSONS_COMPLETED: lessons,
    COURSES_COMPLETED: courseRows.filter((c) => c.completedLessons >= c.totalLessons).length,
    GOALS_COMPLETED: goals,
    PERFECT_SCORES: grades.filter((g) => g.percentage >= 100).length,
    GRADE_AVERAGE: Math.round(avg * 100) / 100,
    STUDY_PLANS_COMPLETED: plans,
    MESSAGES_SENT: messages,
    SUBMISSIONS: submissions.length,
  };
}

/** Award every newly satisfied achievement. Returns the newly earned ones. */
export async function evaluateAchievements(studentId: string, opts: { notify?: boolean; earnedAt?: Date } = {}) {
  const student = await prisma.user.findUnique({ where: { id: studentId }, select: { role: true } });
  if (!student || student.role !== "STUDENT") return [];

  const [catalogue, earned] = await Promise.all([
    prisma.achievement.findMany({ where: { isActive: true }, orderBy: { position: "asc" } }),
    prisma.studentAchievement.findMany({ where: { studentId }, select: { achievementId: true } }),
  ]);
  const have = new Set(earned.map((e) => e.achievementId));
  const pending = catalogue.filter((a) => !have.has(a.id));
  if (pending.length === 0) return [];

  const metrics = await achievementMetrics(studentId);
  const qualified = pending.filter((a) => metrics[a.criteria] >= a.threshold);
  if (qualified.length === 0) return [];

  await prisma.studentAchievement.createMany({
    data: qualified.map((a) => ({ studentId, achievementId: a.id, earnedAt: opts.earnedAt ?? new Date() })),
    skipDuplicates: true,
  });

  if (opts.notify !== false) {
    for (const a of qualified) {
      realtime.toUser(studentId, SOCKET_EVENTS.ACHIEVEMENT_EARNED, { achievementId: a.id, key: a.key, title: a.title, description: a.description, icon: a.icon, color: a.color });
      await notify({ userIds: [studentId], type: "ACHIEVEMENT", title: `Badge earned: ${a.title}`, body: a.description, link: "/achievements" });
    }
  }
  return qualified;
}

/** Catalogue with the student's progress towards each badge. */
export async function achievementProgress(studentId: string) {
  const [catalogue, earned, metrics] = await Promise.all([
    prisma.achievement.findMany({ where: { isActive: true }, orderBy: { position: "asc" } }),
    prisma.studentAchievement.findMany({ where: { studentId } }),
    achievementMetrics(studentId),
  ]);
  const byId = new Map(earned.map((e) => [e.achievementId, e]));
  const items = catalogue.map((a) => {
    const e = byId.get(a.id);
    const current = Math.min(metrics[a.criteria], a.threshold);
    return {
      id: a.id,
      key: a.key,
      title: a.title,
      description: a.description,
      icon: a.icon,
      color: a.color,
      criteria: a.criteria,
      threshold: a.threshold,
      current,
      progress: Math.round((current / a.threshold) * 100),
      earned: Boolean(e),
      earnedAt: e?.earnedAt ?? null,
      celebratedAt: e?.celebratedAt ?? null,
    };
  });
  return {
    earnedCount: items.filter((i) => i.earned).length,
    totalCount: items.length,
    items,
    recent: items
      .filter((i) => i.earned)
      .sort((a, b) => (b.earnedAt?.getTime() ?? 0) - (a.earnedAt?.getTime() ?? 0)),
  };
}
