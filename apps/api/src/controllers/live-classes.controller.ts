import express from "express";
import { randomUUID } from "node:crypto";
import { SOCKET_EVENTS } from "@learnova/constants";
import { liveClassListQuery, liveClassSchema, liveClassUpdateSchema, recordingSchema } from "@learnova/validation";
import { features } from "../config/env";
import { logger } from "../config/logger";
import type { Prisma } from "../generated/prisma/client";
import { closeRoom, createJoinToken, ensureRoom, receiveWebhook, startRecording, stopRecording } from "../lib/livekit";
import { prisma } from "../lib/prisma";
import { realtime } from "../lib/realtime";
import { assertCourseAccess, isCourseTeacher, visibleCourseIds } from "../services/access.service";
import { audit } from "../services/audit.service";
import { notify } from "../services/notification.service";
import { recordActivity } from "../services/progress.service";
import { assetUrl, fullName, teacherLabel, userSummary, userSummarySelect } from "../services/serializers";
import type { AuthUser } from "../types/express";
import { dayRange, parseBoundary, todayKey } from "../utils/dates";
import { ApiError } from "../utils/http";
import { createRoutes, page } from "../utils/router";

/** Students who join more than this many minutes after the start are marked late. */
const LATE_AFTER_MINUTES = 10;
/** Hosts may open the room this many minutes before the scheduled start. */
const EARLY_START_MINUTES = 15;

const r = createRoutes("/live-classes", "Live classes");

const include = {
  course: { select: { id: true, title: true, code: true, color: true, icon: true } },
  teacher: { select: userSummarySelect },
  _count: { select: { recordings: { where: { status: "PUBLISHED" } }, participants: true, attendance: true } },
} satisfies Prisma.LiveClassInclude;

type Row = Prisma.LiveClassGetPayload<{ include: typeof include }>;

async function enrolledStudentIds(courseId: string) {
  const rows = await prisma.enrollment.findMany({ where: { courseId, status: "ACTIVE" }, select: { studentId: true } });
  return rows.map((r) => r.studentId);
}

function serialize(c: Row, user: AuthUser, extra: { attendance?: string | null; isHost?: boolean } = {}) {
  const now = Date.now();
  const isHost = extra.isHost ?? (user.role === "ADMIN" || c.teacherId === user.id);
  const startsIn = Math.round((c.startTime.getTime() - now) / 60000);
  return {
    id: c.id,
    title: c.title,
    description: c.description,
    startTime: c.startTime,
    endTime: c.endTime,
    status: c.status,
    recordingEnabled: c.recordingEnabled,
    startedAt: c.startedAt,
    endedAt: c.endedAt,
    course: c.course,
    teacher: userSummary(c.teacher),
    teacherName: teacherLabel(c.teacher),
    recordingCount: c._count.recordings,
    participantCount: c._count.participants,
    attendanceCount: c._count.attendance,
    isHost,
    canStart: isHost && c.status === "SCHEDULED" && startsIn <= EARLY_START_MINUTES && c.endTime.getTime() > now,
    canJoin: c.status === "LIVE",
    attendance: extra.attendance,
  };
}

async function loadClass(id: string) {
  const c = await prisma.liveClass.findUnique({ where: { id }, include });
  if (!c) throw ApiError.notFound("Live class");
  return c;
}

/** Host = the class teacher, another assigned teacher of the course, or an admin. */
async function assertHost(user: AuthUser, c: { teacherId: string; courseId: string }) {
  if (user.role === "ADMIN" || c.teacherId === user.id) return;
  if (user.role === "TEACHER" && (await isCourseTeacher(user.id, c.courseId))) return;
  throw ApiError.forbidden("Only the class teacher can do that");
}

r.get("/", { summary: "List live classes in visible courses", query: liveClassListQuery }, async ({ query, user }) => {
  const ids = await visibleCourseIds(user);
  const now = new Date();
  const today = dayRange(todayKey(user.timezone), user.timezone);
  const window: Prisma.LiveClassWhereInput =
    query.scope === "upcoming"
      ? { endTime: { gte: now }, status: { in: ["SCHEDULED", "LIVE"] } }
      : query.scope === "past"
        ? { OR: [{ endTime: { lt: now } }, { status: "COMPLETED" }] }
        : query.scope === "today"
          ? { startTime: { gte: today.start, lt: today.end } }
          : {};
  const where: Prisma.LiveClassWhereInput = {
    AND: [
      ids ? { courseId: { in: ids } } : {},
      query.courseId ? { courseId: query.courseId } : {},
      query.status ? { status: query.status } : {},
      query.from || query.to ? { startTime: { gte: parseBoundary(query.from, user.timezone), lte: parseBoundary(query.to, user.timezone, true) } } : {},
      query.search ? { OR: [{ title: { contains: query.search, mode: "insensitive" } }, { course: { title: { contains: query.search, mode: "insensitive" } } }] } : {},
      window,
    ],
  };
  const order = query.scope === "past" ? "desc" : "asc";
  const [rows, total] = await Promise.all([
    prisma.liveClass.findMany({ where, include, orderBy: { startTime: order }, skip: (query.page - 1) * query.pageSize, take: query.pageSize }),
    prisma.liveClass.count({ where }),
  ]);
  let attendance = new Map<string, string>();
  if (user.role === "STUDENT" && rows.length) {
    const marks = await prisma.attendance.findMany({ where: { studentId: user.id, liveClassId: { in: rows.map((c) => c.id) } }, select: { liveClassId: true, status: true } });
    attendance = new Map(marks.map((m) => [m.liveClassId, m.status]));
  }
  const assigned = user.role === "TEACHER" ? new Set(ids ?? []) : null;
  return page(
    rows.map((c) =>
      serialize(c, user, {
        attendance: user.role === "STUDENT" ? (attendance.get(c.id) ?? null) : undefined,
        isHost: user.role === "ADMIN" || c.teacherId === user.id || Boolean(assigned?.has(c.courseId)),
      }),
    ),
    total,
    query,
  );
});

r.post("/", { summary: "Schedule a live class", roles: ["ADMIN", "TEACHER"], body: liveClassSchema }, async ({ body, user, req }) => {
  await assertCourseAccess(user, body.courseId, "manage");
  let teacherId = user.id;
  if (user.role === "ADMIN") {
    const primary = await prisma.courseTeacher.findFirst({ where: { courseId: body.courseId }, orderBy: [{ isPrimary: "desc" }, { assignedAt: "asc" }] });
    if (!primary) throw ApiError.badRequest("Assign a teacher to this course before scheduling classes");
    teacherId = primary.teacherId;
  }
  const start = new Date(body.startTime);
  const end = new Date(body.endTime);
  const clash = await prisma.liveClass.findFirst({ where: { teacherId, status: { in: ["SCHEDULED", "LIVE"] }, startTime: { lt: end }, endTime: { gt: start } }, select: { title: true } });
  if (clash) throw ApiError.conflict(`The teacher already has "${clash.title}" at that time`);
  const created = await prisma.liveClass.create({
    data: { courseId: body.courseId, teacherId, title: body.title, description: body.description, startTime: start, endTime: end, recordingEnabled: body.recordingEnabled, roomId: `lv-${randomUUID()}` },
    include,
  });
  const students = await enrolledStudentIds(body.courseId);
  await notify({ userIds: students, type: "LIVE_CLASS", title: `New live class: ${created.title}`, body: `${created.course.title} · scheduled`, link: `/live-classes/${created.id}`, data: { liveClassId: created.id, startTime: created.startTime.toISOString() } });
  realtime.toCourse(body.courseId, SOCKET_EVENTS.SCHEDULE_UPDATED, { liveClassId: created.id, courseId: body.courseId });
  await audit({ actorId: user.id, action: "liveclass.created", entityType: "LiveClass", entityId: created.id, req });
  return serialize(created, user);
});

r.get("/:id", { summary: "Live class details" }, async ({ params, user }) => {
  const c = await loadClass(params.id);
  await assertCourseAccess(user, c.courseId);
  const [recordings, mine] = await Promise.all([
    prisma.classRecording.findMany({
      where: { liveClassId: c.id, ...(user.role === "STUDENT" ? { status: "PUBLISHED" } : {}) },
      orderBy: { createdAt: "asc" },
      select: { id: true, title: true, status: true, durationSeconds: true, publishedAt: true, fileId: true, url: true },
    }),
    user.role === "STUDENT" ? prisma.attendance.findUnique({ where: { studentId_liveClassId: { studentId: user.id, liveClassId: c.id } }, select: { status: true } }) : null,
  ]);
  const isHost = user.role === "ADMIN" || c.teacherId === user.id || (user.role === "TEACHER" && (await isCourseTeacher(user.id, c.courseId)));
  return {
    ...serialize(c, user, { attendance: user.role === "STUDENT" ? (mine?.status ?? null) : undefined, isHost }),
    videoAvailable: features.livekit,
    recordings: recordings.map((rec) => ({ ...rec, playbackUrl: rec.fileId ? `/files/${rec.fileId}/content` : rec.url })),
  };
});

r.patch("/:id", { summary: "Reschedule, rename or cancel a class", roles: ["ADMIN", "TEACHER"], body: liveClassUpdateSchema }, async ({ params, body, user, req }) => {
  const c = await loadClass(params.id);
  await assertHost(user, c);
  if (c.status === "LIVE" || c.status === "COMPLETED") throw ApiError.conflict("Classes that have started cannot be edited");
  const start = body.startTime ? new Date(body.startTime) : c.startTime;
  const end = body.endTime ? new Date(body.endTime) : c.endTime;
  if (end <= start) throw ApiError.validation({ fields: { endTime: "End time must be after the start time" } });
  const updated = await prisma.liveClass.update({
    where: { id: c.id },
    data: { ...body, startTime: start, endTime: end, ...(body.startTime ? { reminderSentAt: null } : {}) },
    include,
  });
  const rescheduled = start.getTime() !== c.startTime.getTime() || end.getTime() !== c.endTime.getTime();
  if (body.status === "CANCELLED" || rescheduled) {
    const students = await enrolledStudentIds(c.courseId);
    await notify({
      userIds: students,
      type: "LIVE_CLASS",
      title: body.status === "CANCELLED" ? `Class cancelled: ${c.title}` : `Class rescheduled: ${c.title}`,
      body: c.course.title,
      link: `/live-classes/${c.id}`,
      data: { liveClassId: c.id, startTime: updated.startTime.toISOString() },
    });
  }
  realtime.toCourse(c.courseId, SOCKET_EVENTS.SCHEDULE_UPDATED, { liveClassId: c.id, courseId: c.courseId, status: updated.status });
  await audit({ actorId: user.id, action: body.status === "CANCELLED" ? "liveclass.cancelled" : "liveclass.updated", entityType: "LiveClass", entityId: c.id, metadata: { fields: Object.keys(body) }, req });
  return serialize(updated, user);
});

r.delete("/:id", { summary: "Delete a scheduled class that has no attendance yet", roles: ["ADMIN", "TEACHER"] }, async ({ params, user, req }) => {
  const c = await loadClass(params.id);
  await assertHost(user, c);
  const marks = await prisma.attendance.count({ where: { liveClassId: c.id } });
  if (marks || c.status !== "SCHEDULED") throw ApiError.conflict("This class already has attendance. Cancel it instead.");
  await prisma.liveClass.delete({ where: { id: c.id } });
  realtime.toCourse(c.courseId, SOCKET_EVENTS.SCHEDULE_UPDATED, { liveClassId: c.id, courseId: c.courseId, deleted: true });
  await audit({ actorId: user.id, action: "liveclass.deleted", entityType: "LiveClass", entityId: c.id, req });
  return undefined;
});

r.post("/:id/start", { summary: "Start the class (host)", roles: ["ADMIN", "TEACHER"], status: 200 }, async ({ params, user, req }) => {
  const c = await loadClass(params.id);
  await assertHost(user, c);
  if (c.status === "CANCELLED" || c.status === "COMPLETED") throw ApiError.conflict(`This class is ${c.status.toLowerCase()}`);
  if (c.status === "SCHEDULED" && c.startTime.getTime() - Date.now() > EARLY_START_MINUTES * 60000) {
    throw ApiError.badRequest(`You can start the class up to ${EARLY_START_MINUTES} minutes before it begins`);
  }
  await ensureRoom(c.roomId);
  if (c.status === "SCHEDULED") {
    await prisma.liveClass.update({ where: { id: c.id }, data: { status: "LIVE", startedAt: new Date() } });
    if (c.recordingEnabled) {
      try {
        const key = `recordings/${c.id}/${Date.now()}.mp4`;
        const egressId = await startRecording(c.roomId, key);
        if (egressId) await prisma.classRecording.create({ data: { liveClassId: c.id, title: `${c.title} recording`, egressId, url: key, status: "PROCESSING" } });
      } catch (err) {
        logger.error({ err, liveClassId: c.id }, "Could not start the class recording");
      }
    }
    const students = await enrolledStudentIds(c.courseId);
    realtime.toCourse(c.courseId, SOCKET_EVENTS.LIVECLASS_STARTED, { liveClassId: c.id, courseId: c.courseId, title: c.title });
    await notify({ userIds: students, type: "LIVE_CLASS", title: `${c.title} is live now`, body: `${c.course.title} · join from Live Classes`, link: `/live-classes/${c.id}`, data: { liveClassId: c.id } });
    await audit({ actorId: user.id, action: "liveclass.started", entityType: "LiveClass", entityId: c.id, req });
  }
  await prisma.liveClassParticipant.upsert({
    where: { liveClassId_userId: { liveClassId: c.id, userId: user.id } },
    create: { liveClassId: c.id, userId: user.id, role: "HOST" },
    update: { lastJoinedAt: new Date(), leftAt: null, joinCount: { increment: 1 } },
  });
  return createJoinToken({ roomName: c.roomId, identity: user.id, name: fullName(user), isHost: true, metadata: { liveClassId: c.id } });
});

r.post("/:id/join", { summary: "Join a live class and get a room token" }, async ({ params, user }) => {
  const c = await loadClass(params.id);
  await assertCourseAccess(user, c.courseId);
  if (c.status !== "LIVE") throw ApiError.conflict(c.status === "SCHEDULED" ? "The class has not started yet" : `This class is ${c.status.toLowerCase()}`);
  const isHost = user.role === "ADMIN" || c.teacherId === user.id || (user.role === "TEACHER" && (await isCourseTeacher(user.id, c.courseId)));
  // Issue the token first so a misconfigured video server never records a join that did not happen.
  const grant = await createJoinToken({ roomName: c.roomId, identity: user.id, name: fullName(user), isHost, metadata: { liveClassId: c.id } });
  const now = new Date();
  await prisma.liveClassParticipant.upsert({
    where: { liveClassId_userId: { liveClassId: c.id, userId: user.id } },
    create: { liveClassId: c.id, userId: user.id, role: isHost ? "HOST" : "PARTICIPANT" },
    update: { lastJoinedAt: now, leftAt: null, joinCount: { increment: 1 } },
  });
  if (user.role === "STUDENT") {
    const reference = c.startedAt && c.startedAt > c.startTime ? c.startedAt : c.startTime;
    const late = now.getTime() - reference.getTime() > LATE_AFTER_MINUTES * 60000;
    const existing = await prisma.attendance.findUnique({ where: { studentId_liveClassId: { studentId: user.id, liveClassId: c.id } } });
    if (!existing) {
      const row = await prisma.attendance.create({ data: { studentId: user.id, liveClassId: c.id, status: late ? "LATE" : "PRESENT", note: "Recorded when the student joined" } });
      await recordActivity(user.id, "CLASS_ATTENDED", { courseId: c.courseId, referenceId: c.id, metadata: { early: now < c.startTime } });
      const payload = { liveClassId: c.id, studentId: user.id, status: row.status };
      realtime.toUser(user.id, SOCKET_EVENTS.ATTENDANCE_UPDATED, payload);
      realtime.toUser(c.teacherId, SOCKET_EVENTS.ATTENDANCE_UPDATED, payload);
    }
  }
  return grant;
});

r.post("/:id/leave", { summary: "Record that the user left the room", status: 200 }, async ({ params, user }) => {
  const p = await prisma.liveClassParticipant.findUnique({ where: { liveClassId_userId: { liveClassId: params.id, userId: user.id } } });
  if (!p) return { left: false };
  const now = new Date();
  const seconds = p.leftAt ? 0 : Math.max(0, Math.round((now.getTime() - p.lastJoinedAt.getTime()) / 1000));
  await prisma.liveClassParticipant.update({ where: { id: p.id }, data: { leftAt: now, durationSeconds: { increment: seconds } } });
  return { left: true };
});

async function finishClass(classId: string, actorId: string | null) {
  const c = await prisma.liveClass.findUnique({ where: { id: classId }, include: { recordings: { where: { status: "PROCESSING" } }, course: { select: { title: true } } } });
  if (!c || c.status !== "LIVE") return null;
  const now = new Date();
  await prisma.liveClass.update({ where: { id: c.id }, data: { status: "COMPLETED", endedAt: now } });
  // Close open participant sessions.
  const open = await prisma.liveClassParticipant.findMany({ where: { liveClassId: c.id, leftAt: null } });
  for (const p of open) {
    await prisma.liveClassParticipant.update({ where: { id: p.id }, data: { leftAt: now, durationSeconds: { increment: Math.max(0, Math.round((now.getTime() - p.lastJoinedAt.getTime()) / 1000)) } } });
  }
  // Enrolled students who never joined and have no manual mark are absent.
  const students = await enrolledStudentIds(c.courseId);
  const marked = new Set((await prisma.attendance.findMany({ where: { liveClassId: c.id }, select: { studentId: true } })).map((a) => a.studentId));
  const absent = students.filter((s) => !marked.has(s));
  if (absent.length) {
    await prisma.attendance.createMany({ data: absent.map((studentId) => ({ studentId, liveClassId: c.id, status: "ABSENT" as const, recordedById: actorId, note: "Did not join the class" })), skipDuplicates: true });
  }
  for (const rec of c.recordings) if (rec.egressId) await stopRecording(rec.egressId);
  await closeRoom(c.roomId);
  realtime.toCourse(c.courseId, SOCKET_EVENTS.LIVECLASS_ENDED, { liveClassId: c.id, courseId: c.courseId });
  realtime.toCourse(c.courseId, SOCKET_EVENTS.ATTENDANCE_UPDATED, { liveClassId: c.id, courseId: c.courseId });
  if (absent.length) await notify({ userIds: absent, type: "ATTENDANCE", title: `Marked absent: ${c.title}`, body: `${c.course.title}. Contact your teacher if this is wrong.`, link: "/attendance" });
  const { evaluateAchievements } = await import("../services/achievements.service");
  for (const s of students.filter((s) => marked.has(s))) await evaluateAchievements(s);
  return c;
}

r.post("/:id/end", { summary: "End the class, close the room and finalise attendance", roles: ["ADMIN", "TEACHER"], status: 200 }, async ({ params, user, req }) => {
  const c = await loadClass(params.id);
  await assertHost(user, c);
  if (c.status !== "LIVE") throw ApiError.conflict("Only a live class can be ended");
  await finishClass(c.id, user.id);
  await audit({ actorId: user.id, action: "liveclass.ended", entityType: "LiveClass", entityId: c.id, req });
  return serialize(await loadClass(c.id), user);
});

r.get("/:id/participants", { summary: "Who joined, for how long", roles: ["ADMIN", "TEACHER"] }, async ({ params, user }) => {
  const c = await loadClass(params.id);
  await assertHost(user, c);
  const rows = await prisma.liveClassParticipant.findMany({ where: { liveClassId: c.id }, orderBy: { firstJoinedAt: "asc" }, include: { user: { select: userSummarySelect } } });
  return rows.map((p) => ({ ...p, user: userSummary(p.user) }));
});

r.get("/:id/recordings", { summary: "Recordings of a class" }, async ({ params, user }) => {
  const c = await loadClass(params.id);
  await assertCourseAccess(user, c.courseId);
  const rows = await prisma.classRecording.findMany({
    where: { liveClassId: c.id, ...(user.role === "STUDENT" ? { status: "PUBLISHED" } : {}) },
    orderBy: { createdAt: "asc" },
  });
  return rows.map((rec) => ({ ...rec, egressId: undefined, playbackUrl: rec.fileId ? `/files/${rec.fileId}/content` : assetUrl(rec.url) }));
});

r.post("/:id/recordings", { summary: "Attach a recording (uploaded file or link)", roles: ["ADMIN", "TEACHER"], body: recordingSchema }, async ({ params, body, user }) => {
  const c = await loadClass(params.id);
  await assertHost(user, c);
  if (body.fileId) {
    const file = await prisma.file.findUnique({ where: { id: body.fileId } });
    if (!file || file.deletedAt || !file.mimeType.startsWith("video/")) throw ApiError.validation({ fields: { fileId: "Upload a video file" } });
  }
  const rec = await prisma.classRecording.create({
    data: {
      liveClassId: c.id,
      title: body.title ?? `${c.title} recording`,
      fileId: body.fileId ?? null,
      url: body.url ?? null,
      status: body.publish ? "PUBLISHED" : "READY",
      publishedAt: body.publish ? new Date() : null,
    },
  });
  if (body.publish) {
    await notify({ userIds: await enrolledStudentIds(c.courseId), type: "LIVE_CLASS", title: `Recording available: ${c.title}`, body: c.course.title, link: `/live-classes/${c.id}` });
    realtime.toCourse(c.courseId, SOCKET_EVENTS.COURSE_UPDATED, { courseId: c.courseId, liveClassId: c.id });
  }
  return rec;
});

export const liveClassesRouter = r.router;

// ---------------------------------------------------------------------------
// Recording management and the LiveKit webhook
// ---------------------------------------------------------------------------

const rec = createRoutes("/recordings", "Live classes");

rec.post("/:id/publish", { summary: "Publish a ready recording to students", roles: ["ADMIN", "TEACHER"], status: 200 }, async ({ params, user }) => {
  const row = await prisma.classRecording.findUnique({ where: { id: params.id }, include: { liveClass: { include: { course: { select: { title: true } } } } } });
  if (!row) throw ApiError.notFound("Recording");
  await assertHost(user, row.liveClass);
  if (row.status === "PROCESSING" || row.status === "FAILED") throw ApiError.conflict("The recording is not ready yet");
  const updated = await prisma.classRecording.update({ where: { id: row.id }, data: { status: "PUBLISHED", publishedAt: row.publishedAt ?? new Date() } });
  await notify({ userIds: await enrolledStudentIds(row.liveClass.courseId), type: "LIVE_CLASS", title: `Recording available: ${row.liveClass.title}`, body: row.liveClass.course.title, link: `/live-classes/${row.liveClassId}` });
  return updated;
});

rec.delete("/:id", { summary: "Remove a recording", roles: ["ADMIN", "TEACHER"] }, async ({ params, user }) => {
  const row = await prisma.classRecording.findUnique({ where: { id: params.id }, include: { liveClass: true } });
  if (!row) throw ApiError.notFound("Recording");
  await assertHost(user, row.liveClass);
  await prisma.classRecording.delete({ where: { id: row.id } });
  return undefined;
});

export const recordingsRouter = rec.router;

const hook = createRoutes("/integrations", "Integrations");

hook.post(
  "/livekit/webhook",
  { summary: "LiveKit webhook (signed by LiveKit)", isPublic: true, status: 200, use: [express.text({ type: ["application/webhook+json", "application/json"], limit: "256kb" })] },
  async ({ req }) => {
    const raw = typeof req.body === "string" ? req.body : JSON.stringify(req.body ?? {});
    let event;
    try {
      event = await receiveWebhook(raw, req.get("authorization") ?? undefined);
    } catch {
      throw ApiError.unauthorized("Invalid webhook signature");
    }
    const roomName = event.room?.name;
    const liveClass = roomName ? await prisma.liveClass.findUnique({ where: { roomId: roomName }, select: { id: true, courseId: true } }) : null;

    if (event.event === "room_finished" && liveClass) await finishClass(liveClass.id, null);

    if (event.event === "participant_left" && liveClass && event.participant?.identity) {
      const p = await prisma.liveClassParticipant.findUnique({ where: { liveClassId_userId: { liveClassId: liveClass.id, userId: event.participant.identity } } });
      if (p && !p.leftAt) {
        const now = new Date();
        await prisma.liveClassParticipant.update({ where: { id: p.id }, data: { leftAt: now, durationSeconds: { increment: Math.round((now.getTime() - p.lastJoinedAt.getTime()) / 1000) } } });
      }
    }

    if ((event.event === "egress_ended" || event.event === "egress_updated") && event.egressInfo) {
      const info = event.egressInfo;
      const recording = await prisma.classRecording.findFirst({ where: { egressId: info.egressId }, include: { liveClass: { select: { courseId: true, teacherId: true } } } });
      if (recording && event.event === "egress_ended") {
        const file = info.fileResults?.[0];
        if (info.error || !file) {
          await prisma.classRecording.update({ where: { id: recording.id }, data: { status: "FAILED" } });
        } else {
          const stored = await prisma.file.create({
            data: {
              courseId: recording.liveClass.courseId,
              ownerId: recording.liveClass.teacherId,
              purpose: "RECORDING",
              storageKey: file.filename || recording.url || `recordings/${recording.liveClassId}/${recording.id}.mp4`,
              originalName: `${recording.title}.mp4`,
              mimeType: "video/mp4",
              size: Number(file.size ?? 0),
              scanStatus: "SKIPPED",
            },
          });
          await prisma.classRecording.update({
            where: { id: recording.id },
            data: { fileId: stored.id, url: null, status: "READY", durationSeconds: Math.round(Number(file.duration ?? 0n) / 1e9) },
          });
          await notify({ userIds: [recording.liveClass.teacherId], type: "LIVE_CLASS", title: "Recording ready to publish", body: recording.title, link: `/live-classes/${recording.liveClassId}` });
        }
      }
    }
    return { received: true };
  },
);

export const integrationsRouter = hook.router;
