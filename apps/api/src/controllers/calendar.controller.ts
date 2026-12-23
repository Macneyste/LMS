import { z } from "zod";
import { SOCKET_EVENTS } from "@learnova/constants";
import { calendarEventSchema, calendarEventUpdateSchema, calendarQuery, resourceListQuery, resourceSchema } from "@learnova/validation";
import type { Prisma } from "../generated/prisma/client";
import { prisma } from "../lib/prisma";
import { realtime } from "../lib/realtime";
import { assertCourseAccess, visibleCourseIds } from "../services/access.service";
import { audit } from "../services/audit.service";
import { notify } from "../services/notification.service";
import { recordActivity } from "../services/progress.service";
import { assetUrl, fullName } from "../services/serializers";
import type { AuthUser } from "../types/express";
import { parseBoundary } from "../utils/dates";
import { ApiError } from "../utils/http";
import { createRoutes, page } from "../utils/router";

const courseSelect = { id: true, title: true, code: true, color: true, icon: true } as const;

/**
 * Calendar visibility:
 *  - your own events;
 *  - events attached to a course you can see;
 *  - institution-wide exams and holidays published by an administrator.
 */
async function eventScope(user: AuthUser): Promise<Prisma.CalendarEventWhereInput> {
  const ids = await visibleCourseIds(user);
  return {
    OR: [
      { ownerId: user.id },
      ids ? { courseId: { in: ids } } : { courseId: { not: null } },
      { courseId: null, type: { in: ["EXAM", "HOLIDAY"] }, owner: { role: "ADMIN" } },
    ],
  };
}

const c = createRoutes("/calendar", "Calendar");

c.get("/", { summary: "Merged calendar feed: classes, deadlines, study plans and events", query: calendarQuery }, async ({ query, user }) => {
  const tz = user.timezone;
  const from = parseBoundary(query.from, tz)!;
  const to = parseBoundary(query.to, tz, true)!;
  if (to < from) throw ApiError.validation({ fields: { to: "The end of the range must be after its start" } });
  if (to.getTime() - from.getTime() > 400 * 86400000) throw ApiError.validation({ fields: { to: "Choose a range of at most a year" } });
  if (query.courseId) await assertCourseAccess(user, query.courseId);

  const ids = await visibleCourseIds(user);
  const courseFilter = query.courseId ? { courseId: query.courseId } : ids ? { courseId: { in: ids } } : {};
  const student = user.role === "STUDENT";

  const [classes, assignments, plans, events] = await Promise.all([
    prisma.liveClass.findMany({
      where: { ...courseFilter, status: { not: "CANCELLED" }, startTime: { lt: to }, endTime: { gt: from } },
      include: { course: { select: courseSelect } },
      orderBy: { startTime: "asc" },
    }),
    prisma.assignment.findMany({
      where: { ...courseFilter, dueDate: { gte: from, lte: to }, ...(student ? { status: { in: ["PUBLISHED", "CLOSED"] } } : {}) },
      include: { course: { select: courseSelect }, ...(student ? { submissions: { where: { studentId: user.id }, select: { status: true } } } : {}) },
      orderBy: { dueDate: "asc" },
    }),
    student
      ? prisma.studyPlan.findMany({ where: { studentId: user.id, startsAt: { lt: to }, endsAt: { gt: from }, ...(query.courseId ? { courseId: query.courseId } : {}) }, include: { course: { select: courseSelect } }, orderBy: { startsAt: "asc" } })
      : Promise.resolve([]),
    prisma.calendarEvent.findMany({
      where: { AND: [await eventScope(user), { startsAt: { lt: to }, endsAt: { gte: from } }, query.courseId ? { courseId: query.courseId } : {}] },
      include: { course: { select: courseSelect } },
      orderBy: { startsAt: "asc" },
    }),
  ]);

  const items = [
    ...classes.map((x) => ({ id: x.id, source: "liveClass" as const, title: x.title, start: x.startTime, end: x.endTime, allDay: false, color: x.course.color, course: x.course, status: x.status, link: `/live-classes/${x.id}` })),
    ...assignments.map((x) => {
      const sub = (x as typeof x & { submissions?: { status: string }[] }).submissions?.[0];
      return { id: x.id, source: "assignment" as const, title: x.title, start: x.dueDate, end: x.dueDate, allDay: false, color: x.priority === "HIGH" ? "danger" : x.priority === "MEDIUM" ? "warning" : "info", course: x.course, status: sub?.status ?? x.status, priority: x.priority, link: `/assignments/${x.id}` };
    }),
    ...plans.map((x) => ({ id: x.id, source: "studyPlan" as const, title: x.title, start: x.startsAt, end: x.endsAt, allDay: false, color: x.kind === "BREAK" ? "success" : "primary", course: x.course, status: x.status, kind: x.kind, link: "/planner" })),
    ...events.map((x) => ({ id: x.id, source: "event" as const, title: x.title, start: x.startsAt, end: x.endsAt, allDay: x.allDay, color: x.color ?? (x.type === "EXAM" ? "danger" : x.type === "HOLIDAY" ? "success" : "info"), course: x.course, type: x.type, location: x.location, editable: x.ownerId === user.id || user.role === "ADMIN", link: null })),
  ];
  items.sort((a, b) => a.start.getTime() - b.start.getTime());
  return items;
});

async function loadEvent(user: AuthUser, id: string, mode: "view" | "edit") {
  const event = await prisma.calendarEvent.findUnique({ where: { id }, include: { course: { select: courseSelect } } });
  if (!event) throw ApiError.notFound("Event");
  const visible = await prisma.calendarEvent.count({ where: { AND: [{ id }, await eventScope(user)] } });
  if (!visible) throw ApiError.notFound("Event");
  if (mode === "edit" && event.ownerId !== user.id && user.role !== "ADMIN") {
    if (!event.courseId) throw ApiError.forbidden("Only the person who created this event can change it");
    await assertCourseAccess(user, event.courseId, "manage");
  }
  return event;
}

function emitEvent(event: { id: string; ownerId: string; courseId: string | null }) {
  if (event.courseId) realtime.toCourse(event.courseId, SOCKET_EVENTS.SCHEDULE_UPDATED, { eventId: event.id, courseId: event.courseId });
  else realtime.toUser(event.ownerId, SOCKET_EVENTS.SCHEDULE_UPDATED, { eventId: event.id });
}

c.post("/events", { summary: "Create a calendar event", body: calendarEventSchema }, async ({ body, user, req }) => {
  if (body.courseId) {
    if (user.role === "STUDENT") throw ApiError.forbidden("Students can only add personal events");
    await assertCourseAccess(user, body.courseId, "manage");
  }
  if (!body.courseId && (body.type === "EXAM" || body.type === "HOLIDAY") && user.role !== "ADMIN") {
    throw ApiError.forbidden("Only administrators can publish institution-wide exams and holidays");
  }
  const event = await prisma.calendarEvent.create({
    data: { ...body, ownerId: user.id, courseId: body.courseId ?? null, startsAt: new Date(body.startsAt), endsAt: new Date(body.endsAt), color: body.color ?? null, reminderMinutes: body.reminderMinutes ?? null },
    include: { course: { select: courseSelect } },
  });
  emitEvent(event);
  if (event.courseId && (event.type === "EXAM" || event.type === "HOLIDAY")) {
    const students = (await prisma.enrollment.findMany({ where: { courseId: event.courseId, status: "ACTIVE" }, select: { studentId: true } })).map((e) => e.studentId);
    await notify({ userIds: students, type: "ANNOUNCEMENT", title: `${event.type === "EXAM" ? "Exam" : "Holiday"} added: ${event.title}`, body: event.course?.title ?? "", link: "/calendar" });
  }
  if (event.courseId || event.type === "EXAM" || event.type === "HOLIDAY") await audit({ actorId: user.id, action: "calendar.event_created", entityType: "CalendarEvent", entityId: event.id, req });
  return event;
});

c.get("/events/:id", { summary: "A calendar event" }, async ({ params, user }) => loadEvent(user, params.id, "view"));

c.patch("/events/:id", { summary: "Update a calendar event", body: calendarEventUpdateSchema }, async ({ params, body, user }) => {
  const event = await loadEvent(user, params.id, "edit");
  const startsAt = body.startsAt ? new Date(body.startsAt) : event.startsAt;
  const endsAt = body.endsAt ? new Date(body.endsAt) : event.endsAt;
  if (endsAt < startsAt) throw ApiError.validation({ fields: { endsAt: "End must be after the start" } });
  if (body.type && !event.courseId && (body.type === "EXAM" || body.type === "HOLIDAY") && user.role !== "ADMIN") throw ApiError.forbidden("Only administrators can publish exams and holidays");
  const updated = await prisma.calendarEvent.update({
    where: { id: event.id },
    data: { ...body, startsAt, endsAt, ...(body.startsAt || body.reminderMinutes !== undefined ? { reminderSentAt: null } : {}) },
    include: { course: { select: courseSelect } },
  });
  emitEvent(updated);
  return updated;
});

c.delete("/events/:id", { summary: "Delete a calendar event" }, async ({ params, user }) => {
  const event = await loadEvent(user, params.id, "edit");
  await prisma.calendarEvent.delete({ where: { id: event.id } });
  emitEvent(event);
  return undefined;
});

export const calendarRouter = c.router;

// ---------------------------------------------------------------------------
// Resources (course materials and the shared library)
// ---------------------------------------------------------------------------

const res = createRoutes("/resources", "Resources");

const resourceUpdateSchema = z
  .object({
    courseId: z.uuid().nullable(),
    title: z.string().trim().min(1, "Title is required").max(160),
    description: z.string().trim().max(2000).nullable(),
    type: z.enum(["DOCUMENT", "PRESENTATION", "SPREADSHEET", "IMAGE", "VIDEO", "LINK", "OTHER"]),
    url: z.url().nullable(),
  })
  .partial();

const resourceInclude = {
  course: { select: courseSelect },
  uploadedBy: { select: { id: true, firstName: true, lastName: true } },
  file: { select: { id: true, originalName: true, mimeType: true, size: true } },
} satisfies Prisma.ResourceInclude;

type ResourceRow = Prisma.ResourceGetPayload<{ include: typeof resourceInclude }>;

const serializeResource = (r: ResourceRow, user: AuthUser) => ({
  ...r,
  uploadedBy: r.uploadedBy ? fullName(r.uploadedBy) : null,
  url: r.fileId ? `/files/${r.fileId}/content` : assetUrl(r.url),
  canEdit: user.role === "ADMIN" || r.uploadedById === user.id,
});

async function loadResource(user: AuthUser, id: string, mode: "view" | "edit") {
  const r = await prisma.resource.findUnique({ where: { id }, include: resourceInclude });
  if (!r) throw ApiError.notFound("Resource");
  if (r.courseId) await assertCourseAccess(user, r.courseId, mode === "edit" ? "manage" : "view");
  else if (mode === "edit" && user.role !== "ADMIN" && r.uploadedById !== user.id) throw ApiError.forbidden();
  return r;
}

res.get("/", { summary: "Resources in visible courses and the shared library", query: resourceListQuery }, async ({ query, user }) => {
  if (query.courseId) await assertCourseAccess(user, query.courseId);
  const ids = await visibleCourseIds(user);
  const where: Prisma.ResourceWhereInput = {
    AND: [
      query.courseId ? { courseId: query.courseId } : ids ? { OR: [{ courseId: { in: ids } }, { courseId: null }] } : {},
      user.role === "STUDENT" ? { OR: [{ courseId: null }, { course: { status: { not: "DRAFT" } } }] } : {},
      query.type ? { type: query.type } : {},
      query.search ? { OR: [{ title: { contains: query.search, mode: "insensitive" } }, { description: { contains: query.search, mode: "insensitive" } }] } : {},
    ],
  };
  const [rows, total] = await Promise.all([
    prisma.resource.findMany({
      where,
      include: resourceInclude,
      orderBy: query.sort === "title" ? { title: "asc" } : query.sort === "downloads" ? { downloadCount: "desc" } : { createdAt: query.order },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.resource.count({ where }),
  ]);
  return page(rows.map((r) => serializeResource(r, user)), total, query);
});

res.post("/", { summary: "Share a resource", roles: ["ADMIN", "TEACHER"], body: resourceSchema }, async ({ body, user, req }) => {
  if (body.courseId) await assertCourseAccess(user, body.courseId, "manage");
  else if (user.role !== "ADMIN") throw ApiError.forbidden("Choose one of your courses for this resource");
  if (body.fileId) {
    const file = await prisma.file.findUnique({ where: { id: body.fileId } });
    if (!file || file.deletedAt || (user.role !== "ADMIN" && file.ownerId !== user.id)) throw ApiError.validation({ fields: { fileId: "Upload the file again" } });
  }
  const created = await prisma.resource.create({
    data: { ...body, courseId: body.courseId ?? null, fileId: body.fileId ?? null, url: body.url ?? null, type: body.url && !body.fileId ? (body.type === "DOCUMENT" ? "LINK" : body.type) : body.type, uploadedById: user.id },
    include: resourceInclude,
  });
  if (created.courseId) {
    const students = (await prisma.enrollment.findMany({ where: { courseId: created.courseId, status: "ACTIVE" }, select: { studentId: true } })).map((e) => e.studentId);
    realtime.toCourse(created.courseId, SOCKET_EVENTS.COURSE_UPDATED, { courseId: created.courseId, resourceId: created.id });
    await notify({ userIds: students, type: "ANNOUNCEMENT", title: `New resource: ${created.title}`, body: created.course?.title ?? "", link: "/resources" });
  }
  await audit({ actorId: user.id, action: "resource.created", entityType: "Resource", entityId: created.id, req });
  return serializeResource(created, user);
});

res.get("/:id", { summary: "A resource" }, async ({ params, user }) => serializeResource(await loadResource(user, params.id, "view"), user));

res.patch("/:id", { summary: "Update a resource", roles: ["ADMIN", "TEACHER"], body: resourceUpdateSchema }, async ({ params, body, user }) => {
  await loadResource(user, params.id, "edit");
  if (body.courseId) await assertCourseAccess(user, body.courseId, "manage");
  const updated = await prisma.resource.update({ where: { id: params.id }, data: body, include: resourceInclude });
  return serializeResource(updated, user);
});

res.delete("/:id", { summary: "Remove a resource", roles: ["ADMIN", "TEACHER"] }, async ({ params, user, req }) => {
  const r = await loadResource(user, params.id, "edit");
  await prisma.resource.delete({ where: { id: r.id } });
  await audit({ actorId: user.id, action: "resource.deleted", entityType: "Resource", entityId: r.id, metadata: { title: r.title }, req });
  return undefined;
});

res.post("/:id/open", { summary: "Record an open/download and return the link", status: 200 }, async ({ params, user }) => {
  const r = await loadResource(user, params.id, "view");
  await prisma.resource.update({ where: { id: r.id }, data: { downloadCount: { increment: 1 } } });
  if (user.role === "STUDENT") await recordActivity(user.id, "RESOURCE_OPENED", { courseId: r.courseId, referenceId: r.id });
  return { url: r.fileId ? `/files/${r.fileId}/content` : r.url };
});

export const resourcesRouter = res.router;
