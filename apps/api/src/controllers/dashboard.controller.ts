import { prisma } from "../lib/prisma";
import { teacherCourseIds, teacherStudentIds } from "../services/access.service";
import { achievementProgress } from "../services/achievements.service";
import { attendanceSummary } from "../services/attendance.service";
import { cohortPerformance, gpaFor, performanceSeries } from "../services/grades.service";
import { unreadCount } from "../services/notification.service";
import { getStreak, overallProgress } from "../services/progress.service";
import { fullName, teacherLabel, userSummary, userSummarySelect } from "../services/serializers";
import { addDaysToKey, dayRange, monthKey, todayKey } from "../utils/dates";
import { createRoutes } from "../utils/router";

const courseSelect = { id: true, title: true, code: true, color: true, icon: true } as const;

const r = createRoutes("/dashboard", "Dashboard");

/** Student home: every figure is computed from the student's own records. */
r.get("/student", { summary: "Student dashboard", roles: ["STUDENT"] }, async ({ user }) => {
  const tz = user.timezone;
  const today = dayRange(todayKey(tz), tz);
  const now = new Date();
  const courseIds = (await prisma.enrollment.findMany({ where: { studentId: user.id, status: "ACTIVE" }, select: { courseId: true } })).map((e) => e.courseId);

  const [progress, gpa, attendance, streak, classes, assignments, plans, courses, performance, achievements, goals, unread] = await Promise.all([
    overallProgress(user.id),
    gpaFor(user.id),
    attendanceSummary({ studentId: user.id }),
    getStreak(user.id),
    prisma.liveClass.findMany({
      where: { courseId: { in: courseIds }, status: { not: "CANCELLED" }, startTime: { gte: today.start, lt: today.end } },
      orderBy: { startTime: "asc" },
      include: { course: { select: courseSelect }, teacher: { select: userSummarySelect } },
    }),
    prisma.assignment.findMany({
      where: { courseId: { in: courseIds }, status: "PUBLISHED", dueDate: { gte: now }, submissions: { none: { studentId: user.id, status: { in: ["SUBMITTED", "GRADED"] } } } },
      orderBy: { dueDate: "asc" },
      take: 5,
      include: { course: { select: courseSelect }, submissions: { where: { studentId: user.id }, select: { progressPercentage: true, status: true } } },
    }),
    prisma.studyPlan.findMany({ where: { studentId: user.id, startsAt: { gte: today.start, lt: today.end } }, orderBy: { startsAt: "asc" }, include: { course: { select: courseSelect } } }),
    prisma.enrollment.findMany({
      where: { studentId: user.id, status: "ACTIVE" },
      orderBy: { enrolledAt: "asc" },
      select: { course: { select: { ...courseSelect, courseProgress: { where: { studentId: user.id }, select: { progressPercentage: true, completedLessons: true, totalLessons: true, lastLessonId: true } }, teachers: { where: { isPrimary: true }, take: 1, select: { teacher: { select: userSummarySelect } } } } } },
    }),
    performanceSeries(user.id, 6, tz),
    achievementProgress(user.id),
    prisma.studyGoal.findMany({ where: { studentId: user.id, status: "ACTIVE" }, orderBy: [{ targetDate: "asc" }, { createdAt: "desc" }], take: 3, include: { course: { select: courseSelect } } }),
    unreadCount(user.id),
  ]);

  const attendedToday = new Map(
    (await prisma.attendance.findMany({ where: { studentId: user.id, liveClassId: { in: classes.map((c) => c.id) } }, select: { liveClassId: true, status: true } })).map((a) => [a.liveClassId, a.status]),
  );

  return {
    greeting: { firstName: user.firstName, date: todayKey(tz), timezone: tz },
    stats: {
      overallProgress: progress.overall,
      gpa: gpa.gpa,
      gpaLabel: gpa.label,
      attendanceRate: attendance.rate,
      currentStreak: streak.currentStreak,
      longestStreak: streak.longestStreak,
      activeToday: streak.activeToday,
    },
    progress,
    todayClasses: classes.map((c) => ({
      id: c.id,
      title: c.title,
      startTime: c.startTime,
      endTime: c.endTime,
      status: c.status,
      course: c.course,
      teacherName: teacherLabel(c.teacher),
      canJoin: c.status === "LIVE",
      attendance: attendedToday.get(c.id) ?? null,
    })),
    upcomingAssignments: assignments.map((a) => ({
      id: a.id,
      title: a.title,
      dueDate: a.dueDate,
      priority: a.priority,
      course: a.course,
      progress: a.submissions[0]?.progressPercentage ?? 0,
      status: a.submissions[0]?.status ?? "NOT_STARTED",
    })),
    todayPlans: plans,
    courses: courses.map(({ course }) => ({
      id: course.id,
      title: course.title,
      code: course.code,
      color: course.color,
      icon: course.icon,
      teacherName: course.teachers[0] ? teacherLabel(course.teachers[0].teacher) : null,
      progress: course.courseProgress[0]?.progressPercentage ?? 0,
      completedLessons: course.courseProgress[0]?.completedLessons ?? 0,
      totalLessons: course.courseProgress[0]?.totalLessons ?? 0,
      lastLessonId: course.courseProgress[0]?.lastLessonId ?? null,
    })),
    performance,
    achievements: { earnedCount: achievements.earnedCount, totalCount: achievements.totalCount, recent: achievements.recent.slice(0, 4) },
    goals: goals.map((g) => ({ ...g, progress: Math.min(100, Math.round((g.currentValue / g.targetValue) * 100)) })),
    unreadNotifications: unread,
  };
});

/** Teacher home: limited to the courses the teacher is assigned to. */
r.get("/teacher", { summary: "Teacher dashboard", roles: ["TEACHER"] }, async ({ user }) => {
  const tz = user.timezone;
  const today = dayRange(todayKey(tz), tz);
  const now = new Date();
  const courseIds = await teacherCourseIds(user.id);
  const studentIds = await teacherStudentIds(user.id);

  const [courses, classes, toGrade, toGradeCount, deadlines, attendance, performance, unread, upcomingCount] = await Promise.all([
    prisma.course.findMany({
      where: { id: { in: courseIds } },
      orderBy: { title: "asc" },
      select: { ...courseSelect, status: true, _count: { select: { enrollments: { where: { status: "ACTIVE" } } } }, courseProgress: { select: { progressPercentage: true } } },
    }),
    prisma.liveClass.findMany({ where: { courseId: { in: courseIds }, status: { not: "CANCELLED" }, startTime: { gte: today.start, lt: today.end } }, orderBy: { startTime: "asc" }, include: { course: { select: courseSelect } } }),
    prisma.submission.findMany({
      where: { status: "SUBMITTED", assignment: { courseId: { in: courseIds } } },
      orderBy: { submittedAt: "asc" },
      take: 6,
      include: { student: { select: userSummarySelect }, assignment: { select: { id: true, title: true, maximumMarks: true, course: { select: courseSelect } } } },
    }),
    prisma.submission.count({ where: { status: "SUBMITTED", assignment: { courseId: { in: courseIds } } } }),
    prisma.assignment.findMany({ where: { courseId: { in: courseIds }, status: "PUBLISHED", dueDate: { gte: now } }, orderBy: { dueDate: "asc" }, take: 5, include: { course: { select: courseSelect }, _count: { select: { submissions: { where: { status: { in: ["SUBMITTED", "GRADED"] } } } } } } }),
    attendanceSummary({ liveClass: { courseId: { in: courseIds } } }),
    cohortPerformance({ courseIds }, 6, tz),
    unreadCount(user.id),
    prisma.liveClass.count({ where: { courseId: { in: courseIds }, status: "SCHEDULED", startTime: { gte: now, lt: new Date(now.getTime() + 7 * 86400000) } } }),
  ]);

  return {
    greeting: { firstName: user.firstName, date: todayKey(tz), timezone: tz },
    stats: {
      courses: courses.length,
      students: studentIds.length,
      pendingGrading: toGradeCount,
      todayClasses: classes.length,
      upcomingClasses: upcomingCount,
      attendanceRate: attendance.rate,
    },
    todayClasses: classes.map((c) => ({ id: c.id, title: c.title, startTime: c.startTime, endTime: c.endTime, status: c.status, course: c.course, canStart: c.status === "SCHEDULED" && c.startTime.getTime() - now.getTime() <= 15 * 60000 && c.endTime > now })),
    toGrade: toGrade.map((s) => ({ submissionId: s.id, submittedAt: s.submittedAt, isLate: s.isLate, student: userSummary(s.student), assignment: { id: s.assignment.id, title: s.assignment.title, maximumMarks: s.assignment.maximumMarks }, course: s.assignment.course })),
    deadlines: deadlines.map((a) => ({ id: a.id, title: a.title, dueDate: a.dueDate, priority: a.priority, course: a.course, submitted: a._count.submissions })),
    courses: courses.map((c) => ({
      id: c.id,
      title: c.title,
      code: c.code,
      color: c.color,
      icon: c.icon,
      status: c.status,
      students: c._count.enrollments,
      averageProgress: c.courseProgress.length ? Math.round(c.courseProgress.reduce((s, p) => s + p.progressPercentage, 0) / c.courseProgress.length) : 0,
    })),
    performance,
    unreadNotifications: unread,
  };
});

/** Institution overview for administrators. */
r.get("/admin", { summary: "Administrator dashboard", roles: ["ADMIN"] }, async ({ user }) => {
  const tz = user.timezone;
  const todayK = todayKey(tz);
  const today = dayRange(todayK, tz);
  const sixMonthsAgo = dayRange(addDaysToKey(todayK, -182), tz).start;

  const [students, teachers, invited, activeCourses, draftCourses, activeEnrollments, classesToday, liveNow, attendance, performance, enrollments, topCourses, recent, unread, pendingGrading] = await Promise.all([
    prisma.user.count({ where: { role: "STUDENT", status: "ACTIVE", deletedAt: null } }),
    prisma.user.count({ where: { role: "TEACHER", status: "ACTIVE", deletedAt: null } }),
    prisma.user.count({ where: { status: "INVITED", deletedAt: null } }),
    prisma.course.count({ where: { status: "PUBLISHED" } }),
    prisma.course.count({ where: { status: "DRAFT" } }),
    prisma.enrollment.count({ where: { status: "ACTIVE" } }),
    prisma.liveClass.count({ where: { status: { not: "CANCELLED" }, startTime: { gte: today.start, lt: today.end } } }),
    prisma.liveClass.count({ where: { status: "LIVE" } }),
    attendanceSummary({}),
    cohortPerformance({ courseIds: null }, 6, tz),
    prisma.enrollment.findMany({ where: { enrolledAt: { gte: sixMonthsAgo } }, select: { enrolledAt: true } }),
    prisma.course.findMany({
      where: { status: "PUBLISHED" },
      orderBy: { enrollments: { _count: "desc" } },
      take: 5,
      select: { ...courseSelect, _count: { select: { enrollments: { where: { status: "ACTIVE" } } } }, courseProgress: { select: { progressPercentage: true } } },
    }),
    prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 8, include: { actor: { select: { id: true, firstName: true, lastName: true } } } }),
    unreadCount(user.id),
    prisma.submission.count({ where: { status: "SUBMITTED" } }),
  ]);

  const months = new Map<string, number>();
  for (let i = 5; i >= 0; i--) {
    const d = new Date();
    d.setUTCDate(15);
    d.setUTCMonth(d.getUTCMonth() - i);
    months.set(monthKey(d, tz), 0);
  }
  for (const e of enrollments) {
    const k = monthKey(e.enrolledAt, tz);
    if (months.has(k)) months.set(k, months.get(k)! + 1);
  }

  return {
    greeting: { firstName: user.firstName, date: todayK, timezone: tz },
    stats: { students, teachers, invited, activeCourses, draftCourses, activeEnrollments, classesToday, liveNow, attendanceRate: attendance.rate, pendingGrading },
    attendance,
    performance,
    enrollmentTrend: [...months.entries()].map(([month, count]) => ({ month, label: new Date(`${month}-15T00:00:00Z`).toLocaleString("en-US", { month: "short", timeZone: "UTC" }), count })),
    topCourses: topCourses.map((c) => ({
      id: c.id,
      title: c.title,
      code: c.code,
      color: c.color,
      icon: c.icon,
      students: c._count.enrollments,
      averageProgress: c.courseProgress.length ? Math.round(c.courseProgress.reduce((s, p) => s + p.progressPercentage, 0) / c.courseProgress.length) : 0,
    })),
    recentActivity: recent.map((a) => ({ id: a.id, action: a.action, entityType: a.entityType, entityId: a.entityId, createdAt: a.createdAt, actor: a.actor ? fullName(a.actor) : "System" })),
    unreadNotifications: unread,
  };
});

export const dashboardRouter = r.router;
