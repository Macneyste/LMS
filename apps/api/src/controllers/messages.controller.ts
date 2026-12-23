import { z } from "zod";
import { SOCKET_EVENTS } from "@learnova/constants";
import { announcementSchema, conversationCreateSchema, messageListQuery, messageSchema, notificationListQuery, pushTokenSchema } from "@learnova/validation";
import type { Prisma } from "../generated/prisma/client";
import { prisma } from "../lib/prisma";
import { realtime } from "../lib/realtime";
import { assertCourseAccess, canMessage, studentCourseIds, teacherStudentIds, visibleCourseIds } from "../services/access.service";
import { audit } from "../services/audit.service";
import { notify, unreadCount } from "../services/notification.service";
import { getSystemSettings } from "../services/settings.service";
import { fullName, userSummary, userSummarySelect } from "../services/serializers";
import type { AuthUser } from "../types/express";
import { ApiError } from "../utils/http";
import { createRoutes, page } from "../utils/router";

const fileSelect = { id: true, originalName: true, mimeType: true, size: true } as const;

const messageInclude = {
  sender: { select: userSummarySelect },
  attachments: { include: { file: { select: fileSelect } } },
  receipts: { select: { userId: true, readAt: true } },
} satisfies Prisma.MessageInclude;

type MessageRow = Prisma.MessageGetPayload<{ include: typeof messageInclude }>;

function serializeMessage(m: MessageRow, viewerId: string, clientId?: string) {
  return {
    id: m.id,
    conversationId: m.conversationId,
    body: m.deletedAt ? "" : m.body,
    deleted: Boolean(m.deletedAt),
    createdAt: m.createdAt,
    editedAt: m.editedAt,
    sender: userSummary(m.sender),
    mine: m.senderId === viewerId,
    attachments: m.deletedAt ? [] : m.attachments.map((a) => ({ ...a.file, url: `/files/${a.file.id}/content` })),
    readBy: m.receipts.filter((r) => r.userId !== m.senderId).map((r) => ({ userId: r.userId, readAt: r.readAt })),
    clientId,
  };
}

async function participant(user: AuthUser, conversationId: string) {
  const p = await prisma.conversationParticipant.findUnique({ where: { conversationId_userId: { conversationId, userId: user.id } } });
  if (!p) throw ApiError.notFound("Conversation");
  return p;
}

/** Course threads include the course's teachers and active students. */
async function syncCourseParticipants(conversationId: string, courseId: string) {
  const [teachers, students] = await Promise.all([
    prisma.courseTeacher.findMany({ where: { courseId }, select: { teacherId: true } }),
    prisma.enrollment.findMany({ where: { courseId, status: "ACTIVE" }, select: { studentId: true } }),
  ]);
  const ids = [...teachers.map((t) => t.teacherId), ...students.map((s) => s.studentId)];
  await prisma.conversationParticipant.createMany({ data: ids.map((userId) => ({ conversationId, userId })), skipDuplicates: true });
}

// ---------------------------------------------------------------------------
// Conversations and messages
// ---------------------------------------------------------------------------

const c = createRoutes("/conversations", "Messages");

c.get("/", { summary: "The user's conversations with the latest message and unread count", query: z.object({ search: z.string().trim().max(120).optional() }) }, async ({ query, user }) => {
  const rows = await prisma.conversationParticipant.findMany({
    where: {
      userId: user.id,
      ...(query.search
        ? {
            conversation: {
              OR: [
                { title: { contains: query.search, mode: "insensitive" } },
                { course: { title: { contains: query.search, mode: "insensitive" } } },
                { participants: { some: { userId: { not: user.id }, user: { OR: [{ firstName: { contains: query.search, mode: "insensitive" } }, { lastName: { contains: query.search, mode: "insensitive" } }] } } } },
              ],
            },
          }
        : {}),
    },
    include: {
      conversation: {
        include: {
          course: { select: { id: true, title: true, code: true, color: true, icon: true } },
          participants: { where: { userId: { not: user.id } }, take: 3, include: { user: { select: { ...userSummarySelect, lastLoginAt: true } } } },
          messages: { orderBy: { createdAt: "desc" }, take: 1, include: { sender: { select: { id: true, firstName: true, lastName: true } } } },
          _count: { select: { participants: true } },
        },
      },
    },
    orderBy: { conversation: { lastMessageAt: { sort: "desc", nulls: "last" } } },
    take: 200,
  });
  return Promise.all(
    rows.map(async ({ conversation: conv, lastReadAt, mutedAt }) => {
      const unread = await prisma.message.count({ where: { conversationId: conv.id, senderId: { not: user.id }, deletedAt: null, ...(lastReadAt ? { createdAt: { gt: lastReadAt } } : {}) } });
      const last = conv.messages[0];
      const other = conv.participants[0]?.user;
      return {
        id: conv.id,
        type: conv.type,
        title: conv.type === "COURSE" ? (conv.title ?? conv.course?.title ?? "Course") : other ? userSummary(other).displayName : "Conversation",
        course: conv.course,
        participants: conv.participants.map((p) => userSummary(p.user)),
        participantCount: conv._count.participants,
        avatarUrl: conv.type === "DIRECT" && other ? userSummary(other).avatarUrl : null,
        lastMessage: last ? { id: last.id, body: last.deletedAt ? "" : last.body.slice(0, 200), createdAt: last.createdAt, senderId: last.senderId, senderName: fullName(last.sender), mine: last.senderId === user.id } : null,
        lastMessageAt: conv.lastMessageAt,
        unreadCount: unread,
        muted: Boolean(mutedAt),
      };
    }),
  );
});

c.post("/", { summary: "Open a direct conversation (or a course thread)", body: conversationCreateSchema }, async ({ body, user }) => {
  const settings = await getSystemSettings();
  let conversationId: string;
  if (body.participantId) {
    if (!(await canMessage(user, body.participantId, settings.academic.allowStudentMessaging))) throw ApiError.forbidden("You cannot message this person");
    const [x, y] = [user.id, body.participantId].sort();
    const directKey = `${x}:${y}`;
    const existing = await prisma.conversation.findUnique({ where: { directKey } });
    conversationId =
      existing?.id ??
      (
        await prisma.conversation.create({
          data: { type: "DIRECT", directKey, createdById: user.id, participants: { create: [{ userId: user.id }, { userId: body.participantId }] } },
        })
      ).id;
  } else {
    const courseId = body.courseId!;
    await assertCourseAccess(user, courseId);
    const existing = await prisma.conversation.findFirst({ where: { type: "COURSE", courseId } });
    if (existing) conversationId = existing.id;
    else {
      if (user.role === "STUDENT") throw ApiError.forbidden("Your teacher has not opened a course discussion yet");
      const course = await prisma.course.findUniqueOrThrow({ where: { id: courseId }, select: { title: true } });
      conversationId = (await prisma.conversation.create({ data: { type: "COURSE", courseId, title: course.title, createdById: user.id } })).id;
    }
    await syncCourseParticipants(conversationId, courseId);
    if (user.role === "ADMIN") await prisma.conversationParticipant.createMany({ data: [{ conversationId, userId: user.id }], skipDuplicates: true });
  }
  if (body.message) await sendMessage(user, conversationId, { body: body.message, attachmentFileIds: [] });
  return prisma.conversation.findUniqueOrThrow({
    where: { id: conversationId },
    include: { participants: { include: { user: { select: userSummarySelect } } }, course: { select: { id: true, title: true, code: true } } },
  }).then((conv) => ({ ...conv, participants: conv.participants.map((p) => userSummary(p.user)) }));
});

c.get("/:id", { summary: "Conversation details" }, async ({ params, user }) => {
  await participant(user, params.id);
  const conv = await prisma.conversation.findUniqueOrThrow({
    where: { id: params.id },
    include: { course: { select: { id: true, title: true, code: true, color: true, icon: true } }, participants: { include: { user: { select: userSummarySelect } } } },
  });
  return { ...conv, participants: conv.participants.map((p) => ({ ...userSummary(p.user), lastReadAt: p.lastReadAt })) };
});

c.get("/:id/messages", { summary: "Messages, newest last (page backwards with `before`)", query: messageListQuery }, async ({ params, query, user }) => {
  await participant(user, params.id);
  const rows = await prisma.message.findMany({
    where: { conversationId: params.id, ...(query.before ? { createdAt: { lt: new Date(query.before) } } : {}) },
    orderBy: { createdAt: "desc" },
    take: query.limit + 1,
    include: messageInclude,
  });
  const hasMore = rows.length > query.limit;
  const list = rows.slice(0, query.limit).reverse();
  return { messages: list.map((m) => serializeMessage(m, user.id)), hasMore, nextBefore: hasMore ? list[0]?.createdAt : null };
});

async function sendMessage(user: AuthUser, conversationId: string, input: { body: string; attachmentFileIds: string[]; clientId?: string }) {
  const conv = await prisma.conversation.findUnique({ where: { id: conversationId }, include: { participants: { select: { userId: true, mutedAt: true } } } });
  if (!conv || !conv.participants.some((p) => p.userId === user.id)) throw ApiError.notFound("Conversation");

  if (conv.type === "DIRECT") {
    const other = conv.participants.find((p) => p.userId !== user.id);
    const settings = await getSystemSettings();
    if (!other || !(await canMessage(user, other.userId, settings.academic.allowStudentMessaging))) throw ApiError.forbidden("You can no longer message this person");
  } else if (conv.courseId) {
    await assertCourseAccess(user, conv.courseId);
  }
  if (input.attachmentFileIds.length) {
    const files = await prisma.file.count({ where: { id: { in: input.attachmentFileIds }, ownerId: user.id, deletedAt: null, scanStatus: { not: "INFECTED" } } });
    if (files !== new Set(input.attachmentFileIds).size) throw ApiError.validation({ fields: { attachmentFileIds: "One or more files could not be attached" } });
  }
  const now = new Date();
  const message = await prisma.$transaction(async (tx) => {
    const m = await tx.message.create({
      data: {
        conversationId,
        senderId: user.id,
        body: input.body,
        attachments: { create: input.attachmentFileIds.map((fileId) => ({ fileId })) },
        receipts: { create: [{ userId: user.id, readAt: now }] },
      },
      include: messageInclude,
    });
    await tx.conversation.update({ where: { id: conversationId }, data: { lastMessageAt: m.createdAt } });
    await tx.conversationParticipant.update({ where: { conversationId_userId: { conversationId, userId: user.id } }, data: { lastReadAt: m.createdAt } });
    return m;
  });

  const recipients = conv.participants.filter((p) => p.userId !== user.id);
  realtime.toUser(user.id, SOCKET_EVENTS.MESSAGE_SENT, serializeMessage(message, user.id, input.clientId));
  for (const r of recipients) realtime.toUser(r.userId, SOCKET_EVENTS.MESSAGE_RECEIVED, serializeMessage(message, r.userId));
  const active = recipients.filter((r) => !r.mutedAt).map((r) => r.userId);
  if (active.length) {
    await notify({
      userIds: active,
      type: "MESSAGE",
      title: conv.type === "COURSE" ? `${fullName(user)} in ${conv.title ?? "course discussion"}` : `New message from ${fullName(user)}`,
      body: input.body ? input.body.slice(0, 160) : "Sent an attachment",
      link: `/messages/${conversationId}`,
      data: { conversationId, messageId: message.id },
    });
  }
  if (user.role === "STUDENT") {
    const { evaluateAchievements } = await import("../services/achievements.service");
    await evaluateAchievements(user.id);
  }
  return serializeMessage(message, user.id, input.clientId);
}

c.post("/:id/messages", { summary: "Send a message", body: messageSchema }, async ({ params, body, user }) => sendMessage(user, params.id, body));

c.post("/:id/read", { summary: "Mark the whole conversation read", status: 200 }, async ({ params, user }) => {
  await participant(user, params.id);
  const now = new Date();
  const unread = await prisma.message.findMany({ where: { conversationId: params.id, senderId: { not: user.id }, receipts: { none: { userId: user.id } } }, select: { id: true, senderId: true } });
  if (unread.length) await prisma.messageReadReceipt.createMany({ data: unread.map((m) => ({ messageId: m.id, userId: user.id, readAt: now })), skipDuplicates: true });
  await prisma.conversationParticipant.update({ where: { conversationId_userId: { conversationId: params.id, userId: user.id } }, data: { lastReadAt: now } });
  const senders = [...new Set(unread.map((m) => m.senderId))];
  realtime.toUsers(senders, SOCKET_EVENTS.MESSAGE_READ, { conversationId: params.id, userId: user.id, readAt: now, messageIds: unread.map((m) => m.id) });
  realtime.toUser(user.id, SOCKET_EVENTS.MESSAGE_READ, { conversationId: params.id, userId: user.id, readAt: now });
  return { read: unread.length };
});

c.post("/:id/mute", { summary: "Mute or unmute notifications for a conversation", body: z.object({ muted: z.boolean() }), status: 200 }, async ({ params, body, user }) => {
  const p = await participant(user, params.id);
  await prisma.conversationParticipant.update({ where: { id: p.id }, data: { mutedAt: body.muted ? new Date() : null } });
  return { muted: body.muted };
});

export const conversationsRouter = c.router;

const m = createRoutes("/messages", "Messages");

m.post("/:id/read", { summary: "Mark one message read", status: 200 }, async ({ params, user }) => {
  const msg = await prisma.message.findUnique({ where: { id: params.id }, select: { id: true, conversationId: true, senderId: true, createdAt: true } });
  if (!msg) throw ApiError.notFound("Message");
  const p = await participant(user, msg.conversationId);
  if (msg.senderId === user.id) return { read: false };
  const receipt = await prisma.messageReadReceipt.upsert({ where: { messageId_userId: { messageId: msg.id, userId: user.id } }, create: { messageId: msg.id, userId: user.id }, update: {} });
  if (!p.lastReadAt || p.lastReadAt < msg.createdAt) await prisma.conversationParticipant.update({ where: { id: p.id }, data: { lastReadAt: msg.createdAt } });
  realtime.toUser(msg.senderId, SOCKET_EVENTS.MESSAGE_READ, { conversationId: msg.conversationId, userId: user.id, readAt: receipt.readAt, messageIds: [msg.id] });
  return { read: true, readAt: receipt.readAt };
});

m.patch("/:id", { summary: "Edit your message", body: z.object({ body: z.string().trim().min(1).max(5000) }) }, async ({ params, body, user }) => {
  const msg = await prisma.message.findUnique({ where: { id: params.id } });
  if (!msg || msg.senderId !== user.id || msg.deletedAt) throw ApiError.notFound("Message");
  if (Date.now() - msg.createdAt.getTime() > 15 * 60000) throw ApiError.conflict("Messages can only be edited for 15 minutes");
  const updated = await prisma.message.update({ where: { id: msg.id }, data: { body: body.body, editedAt: new Date() }, include: messageInclude });
  realtime.toConversation(msg.conversationId, SOCKET_EVENTS.MESSAGE_RECEIVED, serializeMessage(updated, ""));
  return serializeMessage(updated, user.id);
});

m.delete("/:id", { summary: "Delete your message" }, async ({ params, user }) => {
  const msg = await prisma.message.findUnique({ where: { id: params.id } });
  if (!msg || (msg.senderId !== user.id && user.role !== "ADMIN")) throw ApiError.notFound("Message");
  const updated = await prisma.message.update({ where: { id: msg.id }, data: { deletedAt: new Date() }, include: messageInclude });
  realtime.toConversation(msg.conversationId, SOCKET_EVENTS.MESSAGE_RECEIVED, serializeMessage(updated, ""));
  return undefined;
});

export const messagesRouter = m.router;

/** People the user is allowed to start a conversation with. */
const contacts = createRoutes("/contacts", "Messages");

contacts.get("/", { summary: "People you can message", query: z.object({ search: z.string().trim().max(120).optional(), role: z.enum(["ADMIN", "TEACHER", "STUDENT"]).optional() }) }, async ({ query, user }) => {
  const settings = await getSystemSettings();
  let where: Prisma.UserWhereInput;
  if (user.role === "ADMIN") where = {};
  else if (user.role === "TEACHER") where = { OR: [{ role: { in: ["ADMIN", "TEACHER"] } }, { id: { in: await teacherStudentIds(user.id) } }] };
  else {
    const courses = await studentCourseIds(user.id, prisma, true);
    where = {
      OR: [
        { role: "ADMIN" },
        { role: "TEACHER", teaching: { some: { courseId: { in: courses } } } },
        ...(settings.academic.allowStudentMessaging ? [{ role: "STUDENT" as const, enrollments: { some: { courseId: { in: courses }, status: "ACTIVE" as const } } }] : []),
      ],
    };
  }
  const rows = await prisma.user.findMany({
    where: {
      AND: [
        where,
        { id: { not: user.id }, status: "ACTIVE", deletedAt: null },
        query.role ? { role: query.role } : {},
        query.search ? { OR: [{ firstName: { contains: query.search, mode: "insensitive" } }, { lastName: { contains: query.search, mode: "insensitive" } }, { email: { contains: query.search, mode: "insensitive" } }] } : {},
      ],
    },
    orderBy: [{ role: "asc" }, { firstName: "asc" }],
    take: 100,
    select: userSummarySelect,
  });
  return rows.map(userSummary);
});

export const contactsRouter = contacts.router;

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

const n = createRoutes("/notifications", "Notifications");

n.get("/", { summary: "The user's notifications", query: notificationListQuery }, async ({ query, user }) => {
  const where: Prisma.NotificationWhereInput = {
    userId: user.id,
    ...(query.unread === "true" ? { readAt: null } : query.unread === "false" ? { readAt: { not: null } } : {}),
    ...(query.type ? { type: query.type } : {}),
  };
  const [rows, total, unread] = await Promise.all([
    prisma.notification.findMany({ where, orderBy: { createdAt: "desc" }, skip: (query.page - 1) * query.pageSize, take: query.pageSize }),
    prisma.notification.count({ where }),
    unreadCount(user.id),
  ]);
  const result = page(rows, total, query);
  return { ...result, meta: { ...result.meta, unread } };
});

n.get("/unread-count", { summary: "Unread notification count" }, async ({ user }) => ({ unread: await unreadCount(user.id) }));

n.post("/:id/read", { summary: "Mark a notification read", status: 200 }, async ({ params, user }) => {
  const row = await prisma.notification.findUnique({ where: { id: params.id } });
  if (!row || row.userId !== user.id) throw ApiError.notFound("Notification");
  const updated = row.readAt ? row : await prisma.notification.update({ where: { id: row.id }, data: { readAt: new Date() } });
  realtime.toUser(user.id, SOCKET_EVENTS.NOTIFICATION_READ, { id: row.id, unread: await unreadCount(user.id) });
  return updated;
});

n.post("/read-all", { summary: "Mark every notification read", status: 200 }, async ({ user }) => {
  const { count } = await prisma.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
  realtime.toUser(user.id, SOCKET_EVENTS.NOTIFICATION_READ, { all: true, unread: 0 });
  return { read: count };
});

n.delete("/:id", { summary: "Dismiss a notification" }, async ({ params, user }) => {
  const { count } = await prisma.notification.deleteMany({ where: { id: params.id, userId: user.id } });
  if (!count) throw ApiError.notFound("Notification");
  return undefined;
});

n.post("/push-token", { summary: "Register this device for push notifications", body: pushTokenSchema, status: 200 }, async ({ body, user }) => {
  const row = await prisma.pushToken.upsert({
    where: { token: body.token },
    create: { userId: user.id, token: body.token, platform: body.platform, deviceName: body.deviceName },
    update: { userId: user.id, platform: body.platform, deviceName: body.deviceName, lastUsedAt: new Date(), revokedAt: null },
  });
  return { id: row.id, registered: true };
});

n.delete("/push-token", { summary: "Unregister this device", query: z.object({ token: z.string().min(10).max(255) }) }, async ({ query, user }) => {
  await prisma.pushToken.updateMany({ where: { token: query.token, userId: user.id }, data: { revokedAt: new Date() } });
  return undefined;
});

export const notificationsRouter = n.router;

// ---------------------------------------------------------------------------
// Announcements
// ---------------------------------------------------------------------------

const an = createRoutes("/announcements", "Announcements");

async function announcementScope(user: AuthUser): Promise<Prisma.AnnouncementWhereInput> {
  if (user.role === "ADMIN") return {};
  const ids = await visibleCourseIds(user);
  const audience = user.role === "TEACHER" ? ["EVERYONE", "TEACHERS"] : ["EVERYONE", "STUDENTS"];
  return { audience: { in: audience as ("EVERYONE" | "TEACHERS" | "STUDENTS")[] }, OR: [{ courseId: null }, { courseId: { in: ids ?? [] } }] };
}

an.get("/", { summary: "Announcements for the user", query: z.object({ courseId: z.uuid().optional(), page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(50).default(20) }) }, async ({ query, user }) => {
  const where: Prisma.AnnouncementWhereInput = { AND: [await announcementScope(user), query.courseId ? { courseId: query.courseId } : {}, { publishedAt: { lte: new Date() } }] };
  const [rows, total] = await Promise.all([
    prisma.announcement.findMany({ where, orderBy: { publishedAt: "desc" }, skip: (query.page - 1) * query.pageSize, take: query.pageSize, include: { author: { select: userSummarySelect }, course: { select: { id: true, title: true, code: true, color: true } } } }),
    prisma.announcement.count({ where }),
  ]);
  return page(rows.map((a) => ({ ...a, author: a.author ? userSummary(a.author) : null })), total, query);
});

an.post("/", { summary: "Publish an announcement", roles: ["ADMIN", "TEACHER"], body: announcementSchema }, async ({ body, user, req }) => {
  if (body.courseId) await assertCourseAccess(user, body.courseId, "manage");
  else if (user.role !== "ADMIN") throw ApiError.forbidden("Choose one of your courses");
  const created = await prisma.announcement.create({ data: { ...body, courseId: body.courseId ?? null, authorId: user.id } });
  let recipients: string[];
  if (body.courseId) {
    const students = body.audience === "TEACHERS" ? [] : (await prisma.enrollment.findMany({ where: { courseId: body.courseId, status: "ACTIVE" }, select: { studentId: true } })).map((e) => e.studentId);
    const teachers = body.audience === "STUDENTS" ? [] : (await prisma.courseTeacher.findMany({ where: { courseId: body.courseId }, select: { teacherId: true } })).map((t) => t.teacherId);
    recipients = [...students, ...teachers];
  } else {
    const roles = body.audience === "STUDENTS" ? ["STUDENT"] : body.audience === "TEACHERS" ? ["TEACHER"] : ["STUDENT", "TEACHER", "ADMIN"];
    recipients = (await prisma.user.findMany({ where: { role: { in: roles as ("STUDENT" | "TEACHER" | "ADMIN")[] }, status: "ACTIVE", deletedAt: null }, select: { id: true } })).map((u) => u.id);
  }
  await notify({ userIds: recipients.filter((id) => id !== user.id), type: "ANNOUNCEMENT", title: created.title, body: created.body.slice(0, 200), link: "/announcements", data: { announcementId: created.id } });
  await audit({ actorId: user.id, action: "announcement.published", entityType: "Announcement", entityId: created.id, metadata: { recipients: recipients.length }, req });
  return created;
});

an.delete("/:id", { summary: "Remove an announcement", roles: ["ADMIN", "TEACHER"] }, async ({ params, user }) => {
  const row = await prisma.announcement.findUnique({ where: { id: params.id } });
  if (!row) throw ApiError.notFound("Announcement");
  if (user.role !== "ADMIN" && row.authorId !== user.id) throw ApiError.forbidden();
  await prisma.announcement.delete({ where: { id: row.id } });
  return undefined;
});

export const announcementsRouter = an.router;

