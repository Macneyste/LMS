import type { Request } from "express";
import { SOCKET_EVENTS, type Role } from "@learnova/constants";
import type { CreateStudentInput, CreateTeacherInput, CreateUserInput } from "@learnova/validation";
import { Prisma } from "../generated/prisma/client";
import { prisma, type Db } from "../lib/prisma";
import { realtime } from "../lib/realtime";
import { ApiError } from "../utils/http";
import { dateFromKey, todayKey } from "../utils/dates";
import { audit } from "./audit.service";
import { revokeAllSessions, sendInvitation } from "./auth.service";
import { notify } from "./notification.service";
import { recalculateCourseProgress } from "./progress.service";
import { getSystemSettings } from "./settings.service";
import { assetUrl, fullName } from "./serializers";

const PREFIX: Record<Role, string> = { STUDENT: "STU", TEACHER: "TCH", ADMIN: "ADM" };

/** Next free institution number, e.g. STU-2024-0013. */
async function nextNumber(role: Role, db: Db): Promise<string> {
  const year = new Date().getUTCFullYear();
  const prefix = role === "STUDENT" ? `${PREFIX[role]}-${year}-` : `${PREFIX[role]}-`;
  const latest =
    role === "STUDENT"
      ? await db.studentProfile.findFirst({ where: { studentNumber: { startsWith: prefix } }, orderBy: { studentNumber: "desc" }, select: { studentNumber: true } })
      : role === "TEACHER"
        ? await db.teacherProfile.findFirst({ where: { teacherNumber: { startsWith: prefix } }, orderBy: { teacherNumber: "desc" }, select: { teacherNumber: true } })
        : await db.adminProfile.findFirst({ where: { adminNumber: { startsWith: prefix } }, orderBy: { adminNumber: "desc" }, select: { adminNumber: true } });
  const value = latest && ("studentNumber" in latest ? latest.studentNumber : "teacherNumber" in latest ? latest.teacherNumber : latest.adminNumber);
  const n = value ? Number.parseInt(value.slice(prefix.length), 10) + 1 : 1;
  return `${prefix}${String(Number.isFinite(n) ? n : 1).padStart(4, "0")}`;
}

export const userListSelect = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  phone: true,
  avatarUrl: true,
  role: true,
  status: true,
  lastLoginAt: true,
  createdAt: true,
  emailVerifiedAt: true,
  studentProfile: { select: { studentNumber: true, academicLevel: true, program: true, enrollmentDate: true } },
  teacherProfile: { select: { teacherNumber: true, title: true, department: true, specialization: true, qualification: true, biography: true } },
  adminProfile: { select: { adminNumber: true, jobTitle: true, department: true } },
} satisfies Prisma.UserSelect;

type ListedUser = Prisma.UserGetPayload<{ select: typeof userListSelect }>;

export function serializeUser(u: ListedUser) {
  return {
    ...u,
    fullName: fullName(u),
    avatarUrl: assetUrl(u.avatarUrl),
    emailVerified: Boolean(u.emailVerifiedAt),
    identifier: u.studentProfile?.studentNumber ?? u.teacherProfile?.teacherNumber ?? u.adminProfile?.adminNumber ?? null,
    studentProfile: u.studentProfile ? { ...u.studentProfile, enrollmentDate: u.studentProfile.enrollmentDate.toISOString().slice(0, 10) } : null,
  };
}

interface CreateOptions {
  actorId: string;
  req?: Request;
}

async function assertEmailFree(email: string, db: Db, exceptId?: string) {
  const existing = await db.user.findUnique({ where: { email }, select: { id: true } });
  if (existing && existing.id !== exceptId) throw ApiError.validation({ fields: { email: "An account with this email already exists" } }, "This email is already in use");
}

/** Create an account in INVITED status and send the activation invitation. */
export async function createAccount(
  input: (CreateUserInput | (CreateStudentInput & { role: "STUDENT" }) | (CreateTeacherInput & { role: "TEACHER" })) & { role: Role },
  opts: CreateOptions,
) {
  const settings = await getSystemSettings();
  const user = await prisma.$transaction(async (tx) => {
    await assertEmailFree(input.email, tx);
    const base = {
      email: input.email,
      firstName: input.firstName,
      lastName: input.lastName,
      phone: input.phone ?? null,
      role: input.role,
      status: "INVITED" as const,
      setting: { create: { timezone: settings.academic.defaultTimezone } },
    };
    if (input.role === "STUDENT") {
      const s = input as CreateStudentInput;
      const studentNumber = s.studentNumber ?? (await nextNumber("STUDENT", tx));
      if (s.studentNumber && (await tx.studentProfile.findUnique({ where: { studentNumber } }))) {
        throw ApiError.validation({ fields: { studentNumber: "This student ID is already used" } });
      }
      return tx.user.create({
        data: {
          ...base,
          studentProfile: {
            create: {
              studentNumber,
              enrollmentDate: dateFromKey(s.enrollmentDate ?? todayKey(settings.academic.defaultTimezone)),
              academicLevel: s.academicLevel ?? null,
              program: s.program ?? null,
            },
          },
        },
        select: userListSelect,
      });
    }
    if (input.role === "TEACHER") {
      const t = input as CreateTeacherInput;
      const teacherNumber = t.teacherNumber ?? (await nextNumber("TEACHER", tx));
      if (t.teacherNumber && (await tx.teacherProfile.findUnique({ where: { teacherNumber } }))) {
        throw ApiError.validation({ fields: { teacherNumber: "This teacher ID is already used" } });
      }
      return tx.user.create({
        data: {
          ...base,
          teacherProfile: {
            create: {
              teacherNumber,
              title: t.title ?? null,
              department: t.department ?? null,
              specialization: t.specialization ?? null,
              qualification: t.qualification ?? null,
              biography: t.biography ?? null,
            },
          },
        },
        select: userListSelect,
      });
    }
    return tx.user.create({
      data: { ...base, adminProfile: { create: { adminNumber: await nextNumber("ADMIN", tx) } } },
      select: userListSelect,
    });
  });

  const courseIds = "courseIds" in input ? (input.courseIds ?? []) : [];
  if (courseIds.length && input.role === "STUDENT") await enrollStudent(user.id, courseIds, opts.actorId);
  if (courseIds.length && input.role === "TEACHER") {
    await prisma.courseTeacher.createMany({ data: courseIds.map((courseId) => ({ courseId, teacherId: user.id, assignedById: opts.actorId })), skipDuplicates: true });
  }

  if (input.sendInvitation !== false) await sendInvitation(user.id, opts.actorId);
  await audit({ actorId: opts.actorId, action: "user.created", entityType: "User", entityId: user.id, metadata: { role: user.role, email: user.email }, req: opts.req });
  return serializeUser(user);
}

/** Enroll a student in courses (duplicates are ignored, dropped enrollments re-activated). */
export async function enrollStudent(studentId: string, courseIds: string[], actorId: string, academicTermId?: string | null) {
  const student = await prisma.user.findUnique({ where: { id: studentId }, select: { role: true, firstName: true, lastName: true } });
  if (!student || student.role !== "STUDENT") throw ApiError.badRequest("Enrollments are only for student accounts");
  const courses = await prisma.course.findMany({ where: { id: { in: courseIds } }, select: { id: true, title: true, status: true } });
  if (courses.length !== new Set(courseIds).size) throw ApiError.notFound("Course");
  const archived = courses.find((c) => c.status === "ARCHIVED");
  if (archived) throw ApiError.badRequest(`${archived.title} is archived and cannot take new enrollments`);
  const term = academicTermId ?? (await prisma.academicTerm.findFirst({ where: { isCurrent: true }, select: { id: true } }))?.id ?? null;

  const created: string[] = [];
  for (const c of courses) {
    const existing = await prisma.enrollment.findUnique({ where: { studentId_courseId: { studentId, courseId: c.id } } });
    if (existing && existing.status !== "DROPPED") continue;
    const row = existing
      ? await prisma.enrollment.update({ where: { id: existing.id }, data: { status: "ACTIVE", droppedAt: null, completedAt: null, enrolledAt: new Date(), enrolledById: actorId, academicTermId: term } })
      : await prisma.enrollment.create({ data: { studentId, courseId: c.id, enrolledById: actorId, academicTermId: term } });
    created.push(row.id);
    await recalculateCourseProgress(studentId, c.id);
    realtime.toUser(studentId, SOCKET_EVENTS.ENROLLMENT_CREATED, { enrollmentId: row.id, courseId: c.id });
    realtime.toCourse(c.id, SOCKET_EVENTS.ENROLLMENT_CREATED, { enrollmentId: row.id, courseId: c.id, studentId });
    await notify({ userIds: [studentId], type: "ENROLLMENT", title: `You have been enrolled in ${c.title}`, body: "The course is now available under My Courses.", link: `/courses/${c.id}` });
  }
  if (created.length) await audit({ actorId, action: "enrollment.created", entityType: "User", entityId: studentId, metadata: { courseIds } });
  return created;
}

export async function updateAccount(
  id: string,
  input: Partial<{ firstName: string; lastName: string; email: string; phone: string | null; role: Role }> & Record<string, unknown>,
  actor: { id: string; role: Role },
  req?: Request,
) {
  const user = await prisma.user.findUnique({ where: { id }, select: { id: true, role: true, email: true, deletedAt: true } });
  if (!user || user.deletedAt) throw ApiError.notFound("User");
  if (input.role && input.role !== user.role) {
    if (actor.role !== "ADMIN") throw ApiError.forbidden("Only administrators can change roles");
    if (actor.id === id) throw ApiError.forbidden("You cannot change your own role");
    throw ApiError.badRequest("Changing an account's role is not supported. Create a new account with the required role instead.");
  }
  if (input.email && input.email !== user.email) await assertEmailFree(input.email, prisma, id);

  const profile: Record<string, unknown> = {};
  for (const k of ["studentNumber", "academicLevel", "program", "enrollmentDate", "teacherNumber", "title", "department", "specialization", "qualification", "biography"]) {
    if (k in input && input[k] !== undefined) profile[k] = k === "enrollmentDate" ? dateFromKey(String(input[k])) : input[k];
  }

  const updated = await prisma.user.update({
    where: { id },
    data: {
      firstName: input.firstName,
      lastName: input.lastName,
      phone: input.phone,
      ...(input.email && input.email !== user.email ? { email: input.email, emailVerifiedAt: null } : {}),
      ...(user.role === "STUDENT" && Object.keys(profile).length ? { studentProfile: { update: profile } } : {}),
      ...(user.role === "TEACHER" && Object.keys(profile).length ? { teacherProfile: { update: profile } } : {}),
    },
    select: userListSelect,
  });
  await audit({ actorId: actor.id, action: "user.updated", entityType: "User", entityId: id, metadata: { fields: Object.keys(input) }, req });
  return serializeUser(updated);
}

/** Activate, deactivate or suspend. Deactivation revokes every session immediately. */
export async function setAccountStatus(id: string, status: "ACTIVE" | "INACTIVE" | "SUSPENDED", actorId: string, reason: string | null, req?: Request) {
  if (id === actorId) throw ApiError.forbidden("You cannot change the status of your own account");
  const user = await prisma.user.findUnique({ where: { id }, select: { status: true, passwordHash: true, deletedAt: true } });
  if (!user || user.deletedAt) throw ApiError.notFound("User");
  if (status === "ACTIVE" && !user.passwordHash) throw ApiError.badRequest("This account has not been activated yet. Resend the invitation instead.");
  const updated = await prisma.user.update({ where: { id }, data: { status, ...(status === "ACTIVE" ? { failedLoginAttempts: 0, lockedUntil: null } : {}) }, select: userListSelect });
  if (status !== "ACTIVE") await revokeAllSessions(id, status === "SUSPENDED" ? "account_suspended" : "account_deactivated");
  await audit({ actorId, action: `user.status.${status.toLowerCase()}`, entityType: "User", entityId: id, metadata: { reason }, req });
  return serializeUser(updated);
}

/**
 * Soft delete: the account can no longer sign in and disappears from lists,
 * but academic records (grades, attendance, submissions) are preserved.
 */
export async function softDeleteAccount(id: string, actorId: string, req?: Request) {
  if (id === actorId) throw ApiError.forbidden("You cannot delete your own account");
  const user = await prisma.user.findUnique({ where: { id }, select: { email: true, deletedAt: true } });
  if (!user || user.deletedAt) throw ApiError.notFound("User");
  await prisma.user.update({
    where: { id },
    data: { deletedAt: new Date(), status: "INACTIVE", email: `deleted+${id}@learnova.invalid`, passwordHash: null },
  });
  await revokeAllSessions(id, "account_deleted");
  await audit({ actorId, action: "user.deleted", entityType: "User", entityId: id, metadata: { email: user.email }, req });
}

export { Prisma };
