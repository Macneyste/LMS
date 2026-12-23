import { z } from "zod";
import {
  createStudentSchema,
  createTeacherSchema,
  createUserSchema,
  dateOrDateTime,
  updateStudentSchema,
  updateTeacherSchema,
  updateUserSchema,
  userListQuery,
  userStatusSchema,
} from "@learnova/validation";
import type { Prisma } from "../generated/prisma/client";
import { prisma } from "../lib/prisma";
import { assertStudentAccess, staffCourseScope, teacherStudentIds } from "../services/access.service";
import { attendanceSummary, courseAttendance } from "../services/attendance.service";
import { forgotPassword, revokeAllSessions, sendInvitation } from "../services/auth.service";
import { audit } from "../services/audit.service";
import { gpaFor, performanceSeries } from "../services/grades.service";
import { getStreak, overallProgress } from "../services/progress.service";
import { assetUrl, fullName, teacherLabel } from "../services/serializers";
import { createAccount, serializeUser, setAccountStatus, softDeleteAccount, updateAccount, userListSelect } from "../services/users.service";
import { parseBoundary } from "../utils/dates";
import { ApiError } from "../utils/http";
import { createRoutes, page } from "../utils/router";

// ---------------------------------------------------------------------------
// Shared list query
// ---------------------------------------------------------------------------

function sortFor(sort?: string, order: "asc" | "desc" = "asc"): Prisma.UserOrderByWithRelationInput[] {
  switch (sort) {
    case "createdAt":
      return [{ createdAt: order }];
    case "lastLoginAt":
      return [{ lastLoginAt: order }];
    case "email":
      return [{ email: order }];
    default:
      return [{ firstName: "asc" }, { lastName: "asc" }];
  }
}

function searchWhere(search?: string): Prisma.UserWhereInput {
  if (!search) return {};
  const terms = search.split(/\s+/).filter(Boolean).slice(0, 4);
  return {
    AND: terms.map((t) => ({
      OR: [
        { firstName: { contains: t, mode: "insensitive" } },
        { lastName: { contains: t, mode: "insensitive" } },
        { email: { contains: t, mode: "insensitive" } },
        { studentProfile: { studentNumber: { contains: t, mode: "insensitive" } } },
        { teacherProfile: { teacherNumber: { contains: t, mode: "insensitive" } } },
      ],
    })),
  };
}

async function listUsers(where: Prisma.UserWhereInput, q: z.infer<typeof userListQuery>) {
  const full: Prisma.UserWhereInput = {
    deletedAt: null,
    ...where,
    ...(q.status ? { status: q.status } : {}),
    ...(q.courseId ? { OR: [{ enrollments: { some: { courseId: q.courseId, status: { not: "DROPPED" } } } }, { teaching: { some: { courseId: q.courseId } } }] } : {}),
    ...searchWhere(q.search),
  };
  const [rows, total] = await Promise.all([
    prisma.user.findMany({ where: full, select: userListSelect, orderBy: sortFor(q.sort, q.order), skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
    prisma.user.count({ where: full }),
  ]);
  return page(rows.map(serializeUser), total, q);
}

// ---------------------------------------------------------------------------
// /users — administrators only
// ---------------------------------------------------------------------------

const users = createRoutes("/users", "Users");

users.get("/", { summary: "List users", roles: ["ADMIN"], query: userListQuery }, ({ query }) =>
  listUsers(query.role ? { role: query.role } : {}, query),
);

users.get("/:id", { summary: "Get a user", roles: ["ADMIN"] }, async ({ params }) => {
  const u = await prisma.user.findFirst({ where: { id: params.id, deletedAt: null }, select: userListSelect });
  if (!u) throw ApiError.notFound("User");
  return serializeUser(u);
});

users.post("/", { summary: "Create a user and send an activation invitation", roles: ["ADMIN"], body: createUserSchema }, ({ body, user, req }) =>
  createAccount(body, { actorId: user.id, req }),
);

users.patch("/:id", { summary: "Update a user", roles: ["ADMIN"], body: updateUserSchema }, ({ params, body, user, req }) =>
  updateAccount(params.id, body, user, req),
);

users.patch("/:id/status", { summary: "Activate, deactivate or suspend a user", roles: ["ADMIN"], body: userStatusSchema }, ({ params, body, user, req }) =>
  setAccountStatus(params.id, body.status, user.id, body.reason, req),
);

users.delete("/:id", { summary: "Delete a user (academic records are kept)", roles: ["ADMIN"] }, async ({ params, user, req }) => {
  await softDeleteAccount(params.id, user.id, req);
  return undefined;
});

users.post("/:id/invitation", { summary: "Resend the activation invitation", roles: ["ADMIN"], status: 202 }, async ({ params, user, req }) => {
  await sendInvitation(params.id, user.id);
  await audit({ actorId: user.id, action: "user.invitation_resent", entityType: "User", entityId: params.id, req });
  return { message: "Invitation sent" };
});

users.post("/:id/reset-access", { summary: "Sign the user out everywhere, unlock and email a reset code", roles: ["ADMIN"], status: 202 }, async ({ params, user, req }) => {
  const target = await prisma.user.findFirst({ where: { id: params.id, deletedAt: null } });
  if (!target) throw ApiError.notFound("User");
  if (target.status === "INVITED") {
    await sendInvitation(target.id, user.id);
  } else {
    await prisma.user.update({ where: { id: target.id }, data: { failedLoginAttempts: 0, lockedUntil: null } });
    await revokeAllSessions(target.id, "access_reset");
    await forgotPassword(target.email, req);
  }
  await audit({ actorId: user.id, action: "user.access_reset", entityType: "User", entityId: target.id, req });
  return { message: target.status === "INVITED" ? "Invitation resent" : "The user has been signed out and sent a password reset email" };
});

// ---------------------------------------------------------------------------
// /students
// ---------------------------------------------------------------------------

const students = createRoutes("/students", "Students");

students.get("/", { summary: "List students (teachers see only their students)", roles: ["ADMIN", "TEACHER"], query: userListQuery.omit({ role: true }) }, async ({ query, user }) => {
  const where: Prisma.UserWhereInput = { role: "STUDENT" };
  if (user.role === "TEACHER") where.id = { in: await teacherStudentIds(user.id, prisma, query.courseId) };
  return listUsers(where, { ...query, role: undefined });
});

students.post("/", { summary: "Create a student account", roles: ["ADMIN"], body: createStudentSchema }, ({ body, user, req }) =>
  createAccount({ ...body, role: "STUDENT" }, { actorId: user.id, req }),
);

async function studentOr404(id: string) {
  const s = await prisma.user.findFirst({ where: { id, role: "STUDENT", deletedAt: null }, select: userListSelect });
  if (!s) throw ApiError.notFound("Student");
  return s;
}

students.get("/:id", { summary: "Student details with academic summary" }, async ({ params, user }) => {
  await assertStudentAccess(user, params.id);
  const s = await studentOr404(params.id);
  const scope = await staffCourseScope(user);
  const [progress, gpa, attendance, streak] = await Promise.all([
    overallProgress(params.id, prisma, scope),
    gpaFor(params.id, prisma, scope),
    attendanceSummary({ studentId: params.id, ...(scope ? { liveClass: { courseId: { in: scope } } } : {}) }),
    getStreak(params.id),
  ]);
  return { ...serializeUser(s), summary: { progress, gpa: gpa.gpa, gpaLabel: gpa.label, attendance, streak } };
});

students.patch("/:id", { summary: "Update a student", roles: ["ADMIN"], body: updateStudentSchema }, async ({ params, body, user, req }) => {
  await studentOr404(params.id);
  return updateAccount(params.id, body, user, req);
});

students.get("/:id/courses", { summary: "A student's enrolled courses with progress" }, async ({ params, user }) => {
  await assertStudentAccess(user, params.id);
  const teacherScope = user.role === "TEACHER" ? { course: { teachers: { some: { teacherId: user.id } } } } : {};
  const rows = await prisma.enrollment.findMany({
    where: { studentId: params.id, ...teacherScope },
    orderBy: { enrolledAt: "desc" },
    include: {
      course: {
        include: {
          teachers: { include: { teacher: { select: { firstName: true, lastName: true, teacherProfile: { select: { title: true } } } } } },
          courseProgress: { where: { studentId: params.id } },
        },
      },
    },
  });
  return rows.map((e) => ({
    enrollmentId: e.id,
    status: e.status,
    enrolledAt: e.enrolledAt,
    completedAt: e.completedAt,
    course: {
      id: e.course.id,
      title: e.course.title,
      code: e.course.code,
      color: e.course.color,
      icon: e.course.icon,
      status: e.course.status,
      teachers: e.course.teachers.map((t) => teacherLabel(t.teacher)),
    },
    progress: e.course.courseProgress[0]?.progressPercentage ?? 0,
    completedLessons: e.course.courseProgress[0]?.completedLessons ?? 0,
    totalLessons: e.course.courseProgress[0]?.totalLessons ?? 0,
  }));
});

students.get("/:id/attendance", { summary: "A student's attendance", query: z.object({ from: dateOrDateTime.optional(), to: dateOrDateTime.optional() }) }, async ({ params, user, query }) => {
  await assertStudentAccess(user, params.id);
  const range = { start: parseBoundary(query.from, user.timezone), end: parseBoundary(query.to, user.timezone, true) };
  const teacherScope = user.role === "TEACHER" ? { course: { teachers: { some: { teacherId: user.id } } } } : {};
  const where = { studentId: params.id, liveClass: { startTime: { gte: range.start, lt: range.end }, ...teacherScope } };
  const [summary, byCourse, records] = await Promise.all([
    attendanceSummary(where),
    courseAttendance(params.id, range, prisma, await staffCourseScope(user)),
    prisma.attendance.findMany({
      where,
      orderBy: { liveClass: { startTime: "desc" } },
      take: 100,
      include: { liveClass: { select: { id: true, title: true, startTime: true, endTime: true, course: { select: { id: true, title: true, code: true, color: true, icon: true } } } } },
    }),
  ]);
  return { summary, byCourse, records };
});

students.get("/:id/grades", { summary: "A student's grades and GPA" }, async ({ params, user }) => {
  await assertStudentAccess(user, params.id);
  const isSelf = user.id === params.id;
  const teacherScope = user.role === "TEACHER" ? { assignment: { course: { teachers: { some: { teacherId: user.id } } } } } : {};
  const [gpa, graded] = await Promise.all([
    gpaFor(params.id, prisma, await staffCourseScope(user)),
    prisma.grade.findMany({
      where: { submission: { studentId: params.id, ...teacherScope }, ...(isSelf ? { publishedAt: { not: null } } : {}) },
      orderBy: { gradedAt: "desc" },
      include: { submission: { select: { id: true, assignment: { select: { id: true, title: true, maximumMarks: true, course: { select: { id: true, title: true, code: true } } } } } } },
    }),
  ]);
  return { ...gpa, grades: graded };
});

students.get("/:id/progress", { summary: "A student's learning progress" }, async ({ params, user }) => {
  await assertStudentAccess(user, params.id);
  const tz = user.timezone;
  const scope = await staffCourseScope(user);
  const [overall, courses, streak, performance] = await Promise.all([
    overallProgress(params.id, prisma, scope),
    prisma.courseProgress.findMany({
      where: { studentId: params.id, course: { enrollments: { some: { studentId: params.id, status: { not: "DROPPED" } } } }, ...(scope ? { courseId: { in: scope } } : {}) },
      include: { course: { select: { id: true, title: true, code: true, color: true, icon: true } } },
      orderBy: { course: { title: "asc" } },
    }),
    getStreak(params.id),
    performanceSeries(params.id, 6, tz, prisma, scope),
  ]);
  return { overall, courses, streak, performance };
});

// ---------------------------------------------------------------------------
// /teachers
// ---------------------------------------------------------------------------

const teachers = createRoutes("/teachers", "Teachers");

teachers.get("/", { summary: "List teachers", roles: ["ADMIN", "TEACHER"], query: userListQuery.omit({ role: true }) }, ({ query }) =>
  listUsers({ role: "TEACHER" }, { ...query, role: undefined }),
);

teachers.post("/", { summary: "Create a teacher account", roles: ["ADMIN"], body: createTeacherSchema }, ({ body, user, req }) =>
  createAccount({ ...body, role: "TEACHER" }, { actorId: user.id, req }),
);

function assertTeacherSelfOrAdmin(user: { id: string; role: string }, id: string) {
  if (user.role !== "ADMIN" && user.id !== id) throw ApiError.forbidden();
}

teachers.get("/:id", { summary: "Teacher details" }, async ({ params, user }) => {
  assertTeacherSelfOrAdmin(user, params.id);
  const t = await prisma.user.findFirst({ where: { id: params.id, role: "TEACHER", deletedAt: null }, select: userListSelect });
  if (!t) throw ApiError.notFound("Teacher");
  const [courseCount, studentIds] = await Promise.all([
    prisma.courseTeacher.count({ where: { teacherId: params.id } }),
    teacherStudentIds(params.id),
  ]);
  return { ...serializeUser(t), summary: { courses: courseCount, students: studentIds.length } };
});

teachers.patch("/:id", { summary: "Update a teacher", roles: ["ADMIN"], body: updateTeacherSchema }, async ({ params, body, user, req }) => {
  const t = await prisma.user.findFirst({ where: { id: params.id, role: "TEACHER", deletedAt: null } });
  if (!t) throw ApiError.notFound("Teacher");
  return updateAccount(params.id, body, user, req);
});

teachers.get("/:id/courses", { summary: "Courses assigned to a teacher" }, async ({ params, user }) => {
  assertTeacherSelfOrAdmin(user, params.id);
  const rows = await prisma.courseTeacher.findMany({
    where: { teacherId: params.id },
    include: { course: { include: { _count: { select: { enrollments: { where: { status: { not: "DROPPED" } } } } } } } },
    orderBy: { assignedAt: "asc" },
  });
  return rows.map((r) => ({ ...r.course, thumbnailUrl: assetUrl(r.course.thumbnailUrl), isPrimary: r.isPrimary, studentCount: r.course._count.enrollments }));
});

teachers.get("/:id/students", { summary: "Students taught by a teacher" }, async ({ params, user }) => {
  assertTeacherSelfOrAdmin(user, params.id);
  const ids = await teacherStudentIds(params.id);
  const rows = await prisma.user.findMany({ where: { id: { in: ids }, deletedAt: null }, select: userListSelect, orderBy: [{ firstName: "asc" }] });
  return rows.map(serializeUser);
});

teachers.get(
  "/:id/schedule",
  { summary: "A teacher's live class schedule", query: z.object({ from: dateOrDateTime.optional(), to: dateOrDateTime.optional() }) },
  async ({ params, user, query }) => {
    assertTeacherSelfOrAdmin(user, params.id);
    const start = parseBoundary(query.from, user.timezone) ?? new Date(Date.now() - 86_400_000);
    const end = parseBoundary(query.to, user.timezone, true) ?? new Date(Date.now() + 14 * 86_400_000);
    const rows = await prisma.liveClass.findMany({
      where: { teacherId: params.id, startTime: { gte: start, lt: end }, status: { not: "CANCELLED" } },
      orderBy: { startTime: "asc" },
      include: { course: { select: { id: true, title: true, code: true, color: true, icon: true } } },
    });
    return rows;
  },
);

export const usersRouter = users.router;
export const studentsRouter = students.router;
export const teachersRouter = teachers.router;
export { fullName };
