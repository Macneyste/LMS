import { SOCKET_EVENTS } from "@learnova/constants";
import { enrollmentBulkSchema, enrollmentCreateSchema, enrollmentListQuery, enrollmentUpdateSchema } from "@learnova/validation";
import type { Prisma } from "../generated/prisma/client";
import { prisma } from "../lib/prisma";
import { realtime } from "../lib/realtime";
import { teacherCourseIds } from "../services/access.service";
import { audit } from "../services/audit.service";
import { notify } from "../services/notification.service";
import { recalculateCourseProgress } from "../services/progress.service";
import { userSummary, userSummarySelect } from "../services/serializers";
import { enrollStudent } from "../services/users.service";
import { ApiError } from "../utils/http";
import { createRoutes, page } from "../utils/router";

const r = createRoutes("/enrollments", "Enrollments");

const include = {
  student: { select: { ...userSummarySelect, studentProfile: { select: { studentNumber: true } } } },
  course: { select: { id: true, title: true, code: true, color: true, icon: true, status: true } },
  academicTerm: { select: { id: true, name: true } },
  enrolledBy: { select: { id: true, firstName: true, lastName: true } },
} satisfies Prisma.EnrollmentInclude;

type Row = Prisma.EnrollmentGetPayload<{ include: typeof include }>;

async function withProgress(rows: Row[]) {
  const progress = rows.length
    ? await prisma.courseProgress.findMany({ where: { OR: rows.map((e) => ({ studentId: e.studentId, courseId: e.courseId })) } })
    : [];
  const key = (s: string, c: string) => `${s}:${c}`;
  const map = new Map(progress.map((p) => [key(p.studentId, p.courseId), p.progressPercentage]));
  return rows.map((e) => ({
    id: e.id,
    status: e.status,
    enrolledAt: e.enrolledAt,
    completedAt: e.completedAt,
    droppedAt: e.droppedAt,
    student: { ...userSummary(e.student), studentNumber: e.student.studentProfile?.studentNumber ?? null },
    course: e.course,
    academicTerm: e.academicTerm,
    enrolledBy: e.enrolledBy ? `${e.enrolledBy.firstName} ${e.enrolledBy.lastName}` : null,
    progress: map.get(key(e.studentId, e.courseId)) ?? 0,
  }));
}

r.get("/", { summary: "List enrollments (admins: all, teachers: their courses, students: their own)", query: enrollmentListQuery }, async ({ query, user }) => {
  const scope: Prisma.EnrollmentWhereInput =
    user.role === "ADMIN" ? {} : user.role === "TEACHER" ? { courseId: { in: await teacherCourseIds(user.id) } } : { studentId: user.id };
  const where: Prisma.EnrollmentWhereInput = {
    AND: [
      scope,
      query.courseId ? { courseId: query.courseId } : {},
      query.studentId ? { studentId: query.studentId } : {},
      query.status ? { status: query.status } : {},
      query.search
        ? {
            OR: [
              { student: { firstName: { contains: query.search, mode: "insensitive" } } },
              { student: { lastName: { contains: query.search, mode: "insensitive" } } },
              { student: { email: { contains: query.search, mode: "insensitive" } } },
              { course: { title: { contains: query.search, mode: "insensitive" } } },
              { course: { code: { contains: query.search, mode: "insensitive" } } },
            ],
          }
        : {},
    ],
  };
  const orderBy: Prisma.EnrollmentOrderByWithRelationInput =
    query.sort === "student" ? { student: { firstName: query.order } } : query.sort === "course" ? { course: { title: query.order } } : { enrolledAt: query.order };
  const [rows, total] = await Promise.all([
    prisma.enrollment.findMany({ where, include, orderBy, skip: (query.page - 1) * query.pageSize, take: query.pageSize }),
    prisma.enrollment.count({ where }),
  ]);
  return page(await withProgress(rows), total, query);
});

r.post("/", { summary: "Enroll a student in a course", roles: ["ADMIN"], body: enrollmentCreateSchema }, async ({ body, user }) => {
  const existing = await prisma.enrollment.findUnique({ where: { studentId_courseId: { studentId: body.studentId, courseId: body.courseId } } });
  if (existing && existing.status !== "DROPPED") throw ApiError.conflict("This student is already enrolled in the course");
  const [id] = await enrollStudent(body.studentId, [body.courseId], user.id, body.academicTermId);
  const row = await prisma.enrollment.findUniqueOrThrow({ where: { id }, include });
  return (await withProgress([row]))[0];
});

r.post("/bulk", { summary: "Enroll many students in many courses", roles: ["ADMIN"], body: enrollmentBulkSchema }, async ({ body, user }) => {
  const created: string[] = [];
  const skipped: { studentId: string; reason: string }[] = [];
  for (const studentId of new Set(body.studentIds)) {
    try {
      created.push(...(await enrollStudent(studentId, body.courseIds, user.id, body.academicTermId)));
    } catch (err) {
      skipped.push({ studentId, reason: err instanceof ApiError ? err.message : "Could not enroll" });
    }
  }
  return { created: created.length, skipped };
});

r.get("/:id", { summary: "Enrollment details" }, async ({ params, user }) => {
  const row = await prisma.enrollment.findUnique({ where: { id: params.id }, include });
  if (!row) throw ApiError.notFound("Enrollment");
  if (user.role === "STUDENT" && row.studentId !== user.id) throw ApiError.notFound("Enrollment");
  if (user.role === "TEACHER" && !(await teacherCourseIds(user.id)).includes(row.courseId)) throw ApiError.notFound("Enrollment");
  return (await withProgress([row]))[0];
});

r.patch("/:id", { summary: "Change enrollment status or move it to another course", roles: ["ADMIN"], body: enrollmentUpdateSchema }, async ({ params, body, user, req }) => {
  const row = await prisma.enrollment.findUnique({ where: { id: params.id }, include: { course: { select: { title: true } } } });
  if (!row) throw ApiError.notFound("Enrollment");

  if (body.courseId && body.courseId !== row.courseId) {
    const target = await prisma.course.findUnique({ where: { id: body.courseId }, select: { id: true, title: true, status: true } });
    if (!target) throw ApiError.notFound("Course");
    if (target.status === "ARCHIVED") throw ApiError.badRequest(`${target.title} is archived and cannot take new enrollments`);
    const clash = await prisma.enrollment.findUnique({ where: { studentId_courseId: { studentId: row.studentId, courseId: target.id } } });
    if (clash && clash.status !== "DROPPED") throw ApiError.conflict("The student is already enrolled in that course");
    // Keep the original enrollment (dropped) so its history stays intact, and activate the new one.
    await prisma.$transaction(async (tx) => {
      await tx.enrollment.update({ where: { id: row.id }, data: { status: "DROPPED", droppedAt: new Date() } });
      if (clash) await tx.enrollment.update({ where: { id: clash.id }, data: { status: "ACTIVE", droppedAt: null, completedAt: null, enrolledAt: new Date(), enrolledById: user.id } });
      else await tx.enrollment.create({ data: { studentId: row.studentId, courseId: target.id, enrolledById: user.id, academicTermId: body.academicTermId ?? row.academicTermId } });
    });
    await recalculateCourseProgress(row.studentId, target.id);
    const moved = await prisma.enrollment.findUniqueOrThrow({ where: { studentId_courseId: { studentId: row.studentId, courseId: target.id } }, include });
    realtime.toUser(row.studentId, SOCKET_EVENTS.ENROLLMENT_CREATED, { enrollmentId: moved.id, courseId: target.id });
    realtime.toCourse(target.id, SOCKET_EVENTS.ENROLLMENT_CREATED, { enrollmentId: moved.id, courseId: target.id, studentId: row.studentId });
    await notify({ userIds: [row.studentId], type: "ENROLLMENT", title: `You have been moved to ${target.title}`, body: `Your enrollment in ${row.course.title} was transferred.`, link: `/courses/${target.id}` });
    await audit({ actorId: user.id, action: "enrollment.reassigned", entityType: "Enrollment", entityId: row.id, metadata: { from: row.courseId, to: target.id }, req });
    return (await withProgress([moved]))[0];
  }

  const status = body.status ?? row.status;
  const updated = await prisma.enrollment.update({
    where: { id: row.id },
    data: {
      status,
      academicTermId: body.academicTermId === undefined ? undefined : body.academicTermId,
      completedAt: status === "COMPLETED" ? (row.completedAt ?? new Date()) : null,
      droppedAt: status === "DROPPED" ? (row.droppedAt ?? new Date()) : null,
    },
    include,
  });
  if (status !== row.status) {
    realtime.toUser(row.studentId, SOCKET_EVENTS.COURSE_UPDATED, { courseId: row.courseId, enrollmentStatus: status });
    await audit({ actorId: user.id, action: "enrollment.status_changed", entityType: "Enrollment", entityId: row.id, metadata: { from: row.status, to: status }, req });
  }
  return (await withProgress([updated]))[0];
});

r.delete("/:id", { summary: "Drop an enrollment (records are kept)", roles: ["ADMIN"] }, async ({ params, user, req }) => {
  const row = await prisma.enrollment.findUnique({ where: { id: params.id } });
  if (!row) throw ApiError.notFound("Enrollment");
  if (row.status !== "DROPPED") {
    await prisma.enrollment.update({ where: { id: row.id }, data: { status: "DROPPED", droppedAt: new Date() } });
    realtime.toUser(row.studentId, SOCKET_EVENTS.COURSE_UPDATED, { courseId: row.courseId, enrollmentStatus: "DROPPED" });
    await audit({ actorId: user.id, action: "enrollment.dropped", entityType: "Enrollment", entityId: row.id, req });
  }
  return undefined;
});

export const enrollmentsRouter = r.router;
