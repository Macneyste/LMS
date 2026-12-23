import type { Prisma } from "../generated/prisma/client";
import { prisma, type Db } from "../lib/prisma";
import type { AuthUser } from "../types/express";
import { ApiError } from "../utils/http";

/**
 * Resource-level authorization. Every service calls into here before it
 * reads or changes academic records:
 *  - administrators reach everything;
 *  - teachers reach only courses they are assigned to (and the students
 *    enrolled in them);
 *  - students reach only their own records and courses they are enrolled in.
 */

type Actor = Pick<AuthUser, "id" | "role">;

const VISIBLE_ENROLLMENT: { in: ("ACTIVE" | "COMPLETED")[] } = { in: ["ACTIVE", "COMPLETED"] };

export async function teacherCourseIds(teacherId: string, db: Db = prisma): Promise<string[]> {
  const rows = await db.courseTeacher.findMany({ where: { teacherId }, select: { courseId: true } });
  return rows.map((r) => r.courseId);
}

/** Courses whose records a staff member may read about a student: a teacher's own courses, or everything (undefined) for admins. */
export async function staffCourseScope(user: Actor): Promise<string[] | undefined> {
  return user.role === "TEACHER" ? teacherCourseIds(user.id) : undefined;
}

export async function studentCourseIds(studentId: string, db: Db = prisma, activeOnly = false): Promise<string[]> {
  const rows = await db.enrollment.findMany({
    where: { studentId, status: activeOnly ? "ACTIVE" : VISIBLE_ENROLLMENT },
    select: { courseId: true },
  });
  return rows.map((r) => r.courseId);
}

/** Course ids the actor may see; `null` means unrestricted (administrator). */
export async function visibleCourseIds(actor: Actor, db: Db = prisma): Promise<string[] | null> {
  if (actor.role === "ADMIN") return null;
  if (actor.role === "TEACHER") return teacherCourseIds(actor.id, db);
  return studentCourseIds(actor.id, db);
}

/** Prisma filter for courses the actor may see. */
export async function courseScope(actor: Actor, db: Db = prisma): Promise<Prisma.CourseWhereInput> {
  if (actor.role === "ADMIN") return {};
  if (actor.role === "TEACHER") return { teachers: { some: { teacherId: actor.id } } };
  return {
    status: { in: ["PUBLISHED", "ARCHIVED"] },
    enrollments: { some: { studentId: actor.id, status: VISIBLE_ENROLLMENT } },
  };
}

export async function isCourseTeacher(teacherId: string, courseId: string, db: Db = prisma): Promise<boolean> {
  const row = await db.courseTeacher.findUnique({ where: { courseId_teacherId: { courseId, teacherId } }, select: { id: true } });
  return Boolean(row);
}

export async function isEnrolled(studentId: string, courseId: string, db: Db = prisma): Promise<boolean> {
  const row = await db.enrollment.findUnique({
    where: { studentId_courseId: { studentId, courseId } },
    select: { status: true },
  });
  return Boolean(row && row.status !== "DROPPED");
}

/**
 * `view`: read course content. `manage`: change content, grades, attendance.
 * Students can never manage; teachers must be assigned to the course.
 */
export async function assertCourseAccess(actor: Actor, courseId: string, mode: "view" | "manage" = "view", db: Db = prisma) {
  const course = await db.course.findUnique({ where: { id: courseId }, select: { id: true, status: true } });
  if (!course) throw ApiError.notFound("Course");
  if (actor.role === "ADMIN") return course;
  if (actor.role === "TEACHER") {
    if (await isCourseTeacher(actor.id, courseId, db)) return course;
    throw ApiError.forbidden("You are not assigned to this course");
  }
  if (mode === "manage") throw ApiError.forbidden();
  if (course.status === "DRAFT" || !(await isEnrolled(actor.id, courseId, db))) {
    throw ApiError.forbidden("You are not enrolled in this course");
  }
  return course;
}

/** Can the actor see this student's private academic records? */
export async function canAccessStudent(actor: Actor, studentId: string, db: Db = prisma): Promise<boolean> {
  if (actor.role === "ADMIN") return true;
  if (actor.role === "STUDENT") return actor.id === studentId;
  const shared = await db.enrollment.count({
    where: { studentId, status: { not: "DROPPED" }, course: { teachers: { some: { teacherId: actor.id } } } },
  });
  return shared > 0;
}

export async function assertStudentAccess(actor: Actor, studentId: string, db: Db = prisma) {
  if (!(await canAccessStudent(actor, studentId, db))) throw ApiError.forbidden("You cannot view this student's records");
}

/** Student ids a teacher may see (enrolled in their courses). */
export async function teacherStudentIds(teacherId: string, db: Db = prisma, courseId?: string): Promise<string[]> {
  const rows = await db.enrollment.findMany({
    where: {
      status: { not: "DROPPED" },
      course: { teachers: { some: { teacherId } } },
      ...(courseId ? { courseId } : {}),
    },
    select: { studentId: true },
    distinct: ["studentId"],
  });
  return rows.map((r) => r.studentId);
}

/**
 * Messaging rules: administrators can message anyone; teachers can message
 * staff and students in their courses; students can message their teachers,
 * administrators and (when enabled) classmates in a shared course.
 */
export async function canMessage(from: Actor, toId: string, allowStudentMessaging: boolean, db: Db = prisma): Promise<boolean> {
  if (from.id === toId) return false;
  const to = await db.user.findUnique({ where: { id: toId }, select: { role: true, status: true, deletedAt: true } });
  if (!to || to.deletedAt || to.status !== "ACTIVE") return false;
  if (from.role === "ADMIN" || to.role === "ADMIN") return true;
  if (from.role === "TEACHER" && to.role === "TEACHER") return true;
  if (from.role === "TEACHER" && to.role === "STUDENT") return canAccessStudent(from, toId, db);
  if (from.role === "STUDENT" && to.role === "TEACHER") return canAccessStudent({ id: toId, role: "TEACHER" }, from.id, db);
  if (from.role === "STUDENT" && to.role === "STUDENT") {
    if (!allowStudentMessaging) return false;
    const mine = await studentCourseIds(from.id, db, true);
    const shared = await db.enrollment.count({ where: { studentId: toId, courseId: { in: mine }, status: "ACTIVE" } });
    return shared > 0;
  }
  return false;
}
