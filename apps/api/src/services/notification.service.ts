import { NOTIFICATION_TYPE_LABELS, SOCKET_EVENTS, type NotificationType } from "@learnova/constants";
import { env } from "../config/env";
import { enqueue, registerJob } from "../jobs/queue";
import { renderEmail, sendMail } from "../lib/mailer";
import { prisma } from "../lib/prisma";
import { sendPush } from "../lib/push";
import { realtime } from "../lib/realtime";
import { getSystemSettings } from "./settings.service";

export interface NotifyInput {
  userIds: Iterable<string>;
  type: NotificationType;
  title: string;
  body?: string | null;
  /** Path inside the apps, e.g. /student/assignments/<id>. Role prefix is added per user. */
  link?: string | null;
  data?: Record<string, unknown>;
}

const DEFAULT_CHANNELS = { inApp: true, email: false, push: true };
/** Types that also go out by email unless the user turns it off. */
export const EMAIL_BY_DEFAULT = new Set<NotificationType>(["GRADE", "ENROLLMENT", "DEADLINE", "ANNOUNCEMENT", "LIVE_CLASS"]);

const rolePrefix = { ADMIN: "/admin", TEACHER: "/teacher", STUDENT: "/student" } as const;

/**
 * Create in-app notifications, push them over Socket.IO and queue email and
 * mobile push delivery according to each user's preferences.
 */
export async function notify(input: NotifyInput): Promise<number> {
  const ids = [...new Set(input.userIds)];
  if (ids.length === 0) return 0;

  const [users, prefs, settings] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: ids }, status: "ACTIVE", deletedAt: null }, select: { id: true, role: true } }),
    prisma.notificationPreference.findMany({ where: { userId: { in: ids }, type: input.type } }),
    getSystemSettings(),
  ]);
  const prefByUser = new Map(prefs.map((p) => [p.userId, p]));

  let count = 0;
  for (const user of users) {
    const pref = prefByUser.get(user.id);
    const channels = {
      inApp: pref?.inApp ?? DEFAULT_CHANNELS.inApp,
      email: (pref?.email ?? EMAIL_BY_DEFAULT.has(input.type)) && settings.notifications.emailEnabled,
      push: (pref?.push ?? DEFAULT_CHANNELS.push) && settings.notifications.pushEnabled,
    };
    if (!channels.inApp && !channels.email && !channels.push) continue;

    const link = input.link ? (input.link.startsWith("/admin") || input.link.startsWith("/teacher") || input.link.startsWith("/student") ? input.link : `${rolePrefix[user.role]}${input.link}`) : null;
    const notification = await prisma.notification.create({
      data: {
        userId: user.id,
        type: input.type,
        title: input.title.slice(0, 160),
        body: input.body?.slice(0, 500) ?? null,
        link,
        data: (input.data ?? undefined) as object | undefined,
        // Hidden from the in-app list when the user switched in-app off.
        readAt: channels.inApp ? null : new Date(),
      },
    });
    count++;
    if (channels.inApp) realtime.toUser(user.id, SOCKET_EVENTS.NOTIFICATION_CREATED, notification);
    if (channels.email || channels.push) {
      await enqueue("notification.deliver", { notificationId: notification.id, email: channels.email, push: channels.push });
    }
  }
  return count;
}

interface DeliverJob {
  notificationId: string;
  email: boolean;
  push: boolean;
}

registerJob("notification.deliver", async (raw) => {
  const job = raw as DeliverJob;
  const n = await prisma.notification.findUnique({
    where: { id: job.notificationId },
    include: { user: { select: { email: true, firstName: true, status: true } } },
  });
  if (!n || n.user.status !== "ACTIVE") return;

  if (job.push && !n.pushSentAt) {
    await sendPush(n.userId, { title: n.title, body: n.body, data: { link: n.link, notificationId: n.id, type: n.type } });
    await prisma.notification.update({ where: { id: n.id }, data: { pushSentAt: new Date() } });
  }
  if (job.email && !n.emailSentAt) {
    const { html, text } = renderEmail({
      heading: n.title,
      paragraphs: [`Hi ${n.user.firstName},`, n.body ?? ""].filter(Boolean),
      action: n.link ? { label: "Open Learnova", url: `${env.WEB_URL}${n.link}` } : undefined,
      footer: `You are receiving this because "${NOTIFICATION_TYPE_LABELS[n.type]}" emails are on. Change this in Settings → Notifications.`,
    });
    await sendMail({ to: n.user.email, subject: n.title, html, text });
    await prisma.notification.update({ where: { id: n.id }, data: { emailSentAt: new Date() } });
  }
});

/** Transactional email (invitations, password resets) with retries. */
export interface EmailJob {
  to: string;
  subject: string;
  html: string;
  text: string;
}

registerJob("email.send", async (raw) => {
  await sendMail(raw as EmailJob);
});

export function queueEmail(job: EmailJob) {
  return enqueue("email.send", job);
}

export async function unreadCount(userId: string): Promise<number> {
  return prisma.notification.count({ where: { userId, readAt: null } });
}
