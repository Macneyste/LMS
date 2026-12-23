import { SOCKET_EVENTS } from "@learnova/constants";
import { attendanceBulkSchema, attendanceListQuery, attendanceRecordSchema, attendanceSummaryQuery, attendanceUpdateSchema } from "@learnova/validation";
import type { Prisma } from "../generated/prisma/client";
import { prisma } from "../lib/prisma";
import { realtime } from "../lib/realtime";
import { assertCourseAccess, assertStudentAccess, staffCourseScope, teacherCourseIds } from "../services/access.service";
import { attendanceSummary, courseAttendance } from "../services/attendance.service";
import { audit } from "../services/audit.service";
import { notify } from "../services/notification.service";
import { recordActivity } from "../services/progress.service";
import { userSummary, userSummarySelect } from "../services/serializers";
import type { AuthUser } from "../types/express";
import { addDaysToKey, dayKey, monthRange, parseBoundary, todayKey } from "../utils/dates";
import { ApiError } from "../utils/http";
import { createRoutes, page } from "../utils/router";

/**
 * Attendance is recorded by the class teacher (or an admin). Students can only
 * read their own records: every write route is restricted to ADMIN/TEACHER and
 * checks the teacher is assigned to the class's course.
 */

const r = createRoutes("/attendance", "Attendance");

const include = {
  student: { select: { ...userSummarySelect, studentProfile: { select: { studentNumber: true } } } },
  liveClass: { select: { id: true, title: true, startTime: true, endTime: true, course: { select: { id: true, title: true, code: true, color: true, icon: true } } } },
  recordedBy: { select: { id: true, firstName: true, lastName: true } },
} satisfies Prisma.AttendanceInclude;

type Row = Prisma.AttendanceGetPayload<{ include: typeof include }>;

const serialize = (a: Row) => ({
  id: a.id,
  status: a.status,
  note: a.note,
  recordedAt: a.recordedAt,
  updatedAt: a.updatedAt,
  student: { ...userSummary(a.student), studentNumber: a.student.studentProfile?.studentNumber ?? null },
  liveClass: { id: a.liveClass.id, title: a.liveClass.title, startTime: a.liveClass.startTime, endTime: a.liveClass.endTime },
  course: a.liveClass.course,
  recordedBy: a.recordedBy ? `${a.recordedBy.firstName} ${a.recordedBy.lastName}` : null,
});

async function loadClassForMarking(user: AuthUser, liveClassId: string) {
  const c = await prisma.liveClass.findUnique({ where: { id: liveClassId }, select: { id: true, title: true, courseId: true, startTime: true, status: true, course: { select: { title: true } } } });
  if (!c) throw ApiError.notFound("Live class");
  await assertCourseAccess(user, c.courseId, "manage");
  if (c.status === "CANCELLED") throw ApiError.conflict("Attendance cannot be taken for a cancelled class");
  if (c.startTime.getTime() > Date.now() + 15 * 60000) throw ApiError.conflict("Attendance can be taken once the class begins");
  return c;
}

async function assertEnrolled(studentIds: string[], courseId: string) {
  const rows = await prisma.enrollment.findMany({ where: { courseId, studentId: { in: studentIds }, status: { not: "DROPPED" } }, select: { studentId: true } });
  const ok = new Set(rows.map((r) => r.studentId));
  const missing = studentIds.filter((id) => !ok.has(id));
  if (missing.length) throw ApiError.validation({ fields: { studentId: "Only students enrolled in this course can be marked" }, studentIds: missing });
}

function emitChange(studentId: string, liveClassId: string, courseId: string, status: string) {
  const payload = { studentId, liveClassId, courseId, status };
  realtime.toUser(studentId, SOCKET_EVENTS.ATTENDANCE_UPDATED, payload);
  realtime.toCourse(courseId, SOCKET_EVENTS.ATTENDANCE_UPDATED, { liveClassId, courseId });
}

r.get("/", { summary: "List attendance records (students: their own)", query: attendanceListQuery }, async ({ query, user }) => {
  if (query.studentId && user.role !== "STUDENT") await assertStudentAccess(user, query.studentId);
  if (query.liveClassId && user.role === "TEACHER") {
    const c = await prisma.liveClass.findUnique({ where: { id: query.liveClassId }, select: { courseId: true } });
    if (c) await assertCourseAccess(user, c.courseId, "manage");
  }
  const scope: Prisma.AttendanceWhereInput =
    user.role === "STUDENT" ? { studentId: user.id } : user.role === "TEACHER" ? { liveClass: { courseId: { in: await teacherCourseIds(user.id) } } } : {};
  const where: Prisma.AttendanceWhereInput = {
    AND: [
      scope,
      query.studentId && user.role !== "STUDENT" ? { studentId: query.studentId } : {},
      query.liveClassId ? { liveClassId: query.liveClassId } : {},
      query.courseId ? { liveClass: { courseId: query.courseId } } : {},
      query.status ? { status: query.status } : {},
      query.from || query.to ? { liveClass: { startTime: { gte: parseBoundary(query.from, user.timezone), lte: parseBoundary(query.to, user.timezone, true) } } } : {},
      query.search
        ? { OR: [{ student: { firstName: { contains: query.search, mode: "insensitive" } } }, { student: { lastName: { contains: query.search, mode: "insensitive" } } }, { liveClass: { title: { contains: query.search, mode: "insensitive" } } }] }
        : {},
    ],
  };
  const [rows, total] = await Promise.all([
    prisma.attendance.findMany({
      where,
      include,
      orderBy: query.sort === "student" ? [{ student: { firstName: "asc" } }] : [{ liveClass: { startTime: query.order } }, { student: { firstName: "asc" } }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.attendance.count({ where }),
  ]);
  return page(rows.map(serialize), total, query);
});

r.get("/summary", { summary: "Attendance rate, counts, per-course breakdown and daily trend", query: attendanceSummaryQuery }, async ({ query, user }) => {
  const tz = user.timezone;
  const studentId = user.role === "STUDENT" ? user.id : query.studentId;
  if (studentId && user.role !== "STUDENT") await assertStudentAccess(user, studentId);
  if (query.courseId) await assertCourseAccess(user, query.courseId, user.role === "STUDENT" ? "view" : "manage");

  const range = query.month ? monthRange(query.month, tz) : null;
  const courseIds = user.role === "TEACHER" && !query.courseId ? await teacherCourseIds(user.id) : null;
  const where: Prisma.AttendanceWhereInput = {
    ...(studentId ? { studentId } : {}),
    liveClass: {
      ...(query.courseId ? { courseId: query.courseId } : courseIds ? { courseId: { in: courseIds } } : {}),
      ...(range ? { startTime: { gte: range.start, lt: range.end } } : {}),
    },
  };
  const overall = await attendanceSummary(where);

  // Daily trend (30 days or the month), for the attendance chart.
  const trendStart = range?.start ?? new Date(Date.now() - 29 * 86400000);
  const trendRows = await prisma.attendance.findMany({
    where: { ...where, liveClass: { ...(where.liveClass as object), startTime: { gte: trendStart, lt: range?.end ?? new Date(Date.now() + 86400000) } } },
    select: { status: true, liveClass: { select: { startTime: true } } },
  });
  const days = new Map<string, { present: number; late: number; absent: number; excused: number }>();
  const first = dayKey(trendStart, tz);
  const last = range ? dayKey(new Date(range.end.getTime() - 1), tz) : todayKey(tz);
  for (let k = first; k <= last; k = addDaysToKey(k, 1)) days.set(k, { present: 0, late: 0, absent: 0, excused: 0 });
  for (const row of trendRows) {
    const bucket = days.get(dayKey(row.liveClass.startTime, tz));
    if (bucket) bucket[row.status.toLowerCase() as keyof typeof bucket]++;
  }
  const trend = [...days.entries()].map(([date, c]) => {
    const eligible = c.present + c.late + c.absent;
    return { date, ...c, rate: eligible ? Math.round(((c.present + c.late) / eligible) * 100) : null };
  });

  const byCourse = studentId ? await courseAttendance(studentId, range ?? {}, prisma, await staffCourseScope(user)) : [];
  return { ...overall, courses: byCourse, trend };
});

r.get("/classes/:id", { summary: "Roster for one class with each student's mark", roles: ["ADMIN", "TEACHER"] }, async ({ params, user }) => {
  const c = await prisma.liveClass.findUnique({ where: { id: params.id }, select: { id: true, title: true, courseId: true, startTime: true, endTime: true, status: true } });
  if (!c) throw ApiError.notFound("Live class");
  await assertCourseAccess(user, c.courseId, "manage");
  const [enrolled, marks] = await Promise.all([
    prisma.enrollment.findMany({ where: { courseId: c.courseId, status: { not: "DROPPED" } }, orderBy: { student: { firstName: "asc" } }, select: { student: { select: { ...userSummarySelect, studentProfile: { select: { studentNumber: true } } } } } }),
    prisma.attendance.findMany({ where: { liveClassId: c.id } }),
  ]);
  const byStudent = new Map(marks.map((m) => [m.studentId, m]));
  return {
    liveClass: c,
    roster: enrolled.map(({ student }) => {
      const m = byStudent.get(student.id);
      return { student: { ...userSummary(student), studentNumber: student.studentProfile?.studentNumber ?? null }, attendanceId: m?.id ?? null, status: m?.status ?? null, note: m?.note ?? null };
    }),
  };
});

r.post("/", { summary: "Record one student's attendance", roles: ["ADMIN", "TEACHER"], body: attendanceRecordSchema }, async ({ body, user, req }) => {
  const c = await loadClassForMarking(user, body.liveClassId);
  await assertEnrolled([body.studentId], c.courseId);
  const before = await prisma.attendance.findUnique({ where: { studentId_liveClassId: { studentId: body.studentId, liveClassId: c.id } } });
  const row = await prisma.attendance.upsert({
    where: { studentId_liveClassId: { studentId: body.studentId, liveClassId: c.id } },
    create: { studentId: body.studentId, liveClassId: c.id, status: body.status, note: body.note, recordedById: user.id },
    update: { status: body.status, note: body.note, recordedById: user.id },
    include,
  });
  if (!before && (body.status === "PRESENT" || body.status === "LATE")) await recordActivity(body.studentId, "CLASS_ATTENDED", { courseId: c.courseId, referenceId: c.id, occurredAt: c.startTime });
  emitChange(body.studentId, c.id, c.courseId, row.status);
  if (body.status === "ABSENT" && before?.status !== "ABSENT") await notify({ userIds: [body.studentId], type: "ATTENDANCE", title: `Marked absent: ${c.title}`, body: c.course.title, link: "/attendance" });
  await audit({ actorId: user.id, action: before ? "attendance.updated" : "attendance.recorded", entityType: "Attendance", entityId: row.id, metadata: { from: before?.status ?? null, to: row.status }, req });
  return serialize(row);
});

r.post("/bulk", { summary: "Record attendance for a whole class", roles: ["ADMIN", "TEACHER"], body: attendanceBulkSchema, status: 200 }, async ({ body, user, req }) => {
  const c = await loadClassForMarking(user, body.liveClassId);
  const ids = body.records.map((x) => x.studentId);
  if (new Set(ids).size !== ids.length) throw ApiError.validation({ fields: { records: "Each student can only appear once" } });
  await assertEnrolled(ids, c.courseId);
  const existing = new Map((await prisma.attendance.findMany({ where: { liveClassId: c.id, studentId: { in: ids } } })).map((a) => [a.studentId, a]));
  await prisma.$transaction(
    body.records.map((rec) =>
      prisma.attendance.upsert({
        where: { studentId_liveClassId: { studentId: rec.studentId, liveClassId: c.id } },
        create: { studentId: rec.studentId, liveClassId: c.id, status: rec.status, note: rec.note, recordedById: user.id },
        update: { status: rec.status, note: rec.note, recordedById: user.id },
      }),
    ),
  );
  const newlyAbsent: string[] = [];
  for (const rec of body.records) {
    const prev = existing.get(rec.studentId);
    if (!prev && (rec.status === "PRESENT" || rec.status === "LATE")) await recordActivity(rec.studentId, "CLASS_ATTENDED", { courseId: c.courseId, referenceId: c.id, occurredAt: c.startTime });
    if (rec.status === "ABSENT" && prev?.status !== "ABSENT") newlyAbsent.push(rec.studentId);
    if (prev?.status !== rec.status) realtime.toUser(rec.studentId, SOCKET_EVENTS.ATTENDANCE_UPDATED, { studentId: rec.studentId, liveClassId: c.id, courseId: c.courseId, status: rec.status });
  }
  realtime.toCourse(c.courseId, SOCKET_EVENTS.ATTENDANCE_UPDATED, { liveClassId: c.id, courseId: c.courseId });
  if (newlyAbsent.length) await notify({ userIds: newlyAbsent, type: "ATTENDANCE", title: `Marked absent: ${c.title}`, body: c.course.title, link: "/attendance" });
  await audit({ actorId: user.id, action: "attendance.bulk_recorded", entityType: "LiveClass", entityId: c.id, metadata: { count: body.records.length }, req });
  return { saved: body.records.length };
});

r.patch("/:id", { summary: "Correct an attendance record", roles: ["ADMIN", "TEACHER"], body: attendanceUpdateSchema }, async ({ params, body, user, req }) => {
  const existing = await prisma.attendance.findUnique({ where: { id: params.id }, include: { liveClass: { select: { courseId: true, title: true } } } });
  if (!existing) throw ApiError.notFound("Attendance record");
  await assertCourseAccess(user, existing.liveClass.courseId, "manage");
  const row = await prisma.attendance.update({ where: { id: existing.id }, data: { status: body.status, note: body.note, recordedById: user.id }, include });
  emitChange(existing.studentId, existing.liveClassId, existing.liveClass.courseId, row.status);
  if (existing.status !== row.status) {
    await notify({ userIds: [existing.studentId], type: "ATTENDANCE", title: `Attendance updated: ${existing.liveClass.title}`, body: `Now marked ${row.status.toLowerCase()}`, link: "/attendance" });
  }
  await audit({ actorId: user.id, action: "attendance.updated", entityType: "Attendance", entityId: row.id, metadata: { from: existing.status, to: row.status }, req });
  return serialize(row);
});

export const attendanceRouter = r.router;
