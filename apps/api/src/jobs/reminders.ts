import { logger } from "../config/logger";
import { prisma } from "../lib/prisma";
import { notify } from "../services/notification.service";
import { getSystemSettings } from "../services/settings.service";
import { teacherLabel } from "../services/serializers";
import { registerJob } from "./queue";

/**
 * Runs every minute: upcoming live classes, assignment deadlines, study plan
 * and calendar reminders. `reminderSentAt` makes every reminder idempotent.
 */
export async function scanReminders(now = new Date()) {
  const settings = await getSystemSettings();
  const sent = { classes: 0, deadlines: 0, plans: 0, events: 0 };

  // Upcoming live classes.
  const classWindow = new Date(now.getTime() + settings.notifications.classReminderMinutes * 60_000);
  const classes = await prisma.liveClass.findMany({
    where: { status: "SCHEDULED", reminderSentAt: null, startTime: { gt: now, lte: classWindow } },
    include: {
      course: { select: { title: true, enrollments: { where: { status: "ACTIVE" }, select: { studentId: true } } } },
      teacher: { select: { firstName: true, lastName: true, teacherProfile: { select: { title: true } } } },
    },
  });
  for (const c of classes) {
    const claimed = await prisma.liveClass.updateMany({ where: { id: c.id, reminderSentAt: null }, data: { reminderSentAt: now } });
    if (!claimed.count) continue;
    const minutes = Math.max(1, Math.round((c.startTime.getTime() - now.getTime()) / 60_000));
    await notify({
      userIds: c.course.enrollments.map((e) => e.studentId),
      type: "LIVE_CLASS",
      title: `${c.course.title} starts in ${minutes} minutes`,
      body: `${c.title} with ${teacherLabel(c.teacher)}`,
      link: `/live-classes/${c.id}`,
      data: { liveClassId: c.id },
    });
    sent.classes++;
  }

  // Assignment deadlines for students who have not submitted.
  const deadlineWindow = new Date(now.getTime() + settings.notifications.deadlineReminderHours * 3_600_000);
  const assignments = await prisma.assignment.findMany({
    where: { status: "PUBLISHED", reminderSentAt: null, dueDate: { gt: now, lte: deadlineWindow } },
    include: {
      course: { select: { title: true, enrollments: { where: { status: "ACTIVE" }, select: { studentId: true } } } },
      submissions: { where: { status: { in: ["SUBMITTED", "GRADED"] } }, select: { studentId: true } },
    },
  });
  for (const a of assignments) {
    const claimed = await prisma.assignment.updateMany({ where: { id: a.id, reminderSentAt: null }, data: { reminderSentAt: now } });
    if (!claimed.count) continue;
    const done = new Set(a.submissions.map((s) => s.studentId));
    const hours = Math.max(1, Math.round((a.dueDate.getTime() - now.getTime()) / 3_600_000));
    await notify({
      userIds: a.course.enrollments.map((e) => e.studentId).filter((id) => !done.has(id)),
      type: "DEADLINE",
      title: `${a.title} is due in ${hours} hour${hours === 1 ? "" : "s"}`,
      body: a.course.title,
      link: `/assignments/${a.id}`,
      data: { assignmentId: a.id },
    });
    sent.deadlines++;
  }

  // Study plan reminders.
  const plans = await prisma.studyPlan.findMany({
    where: { status: "PLANNED", reminderSentAt: null, reminderMinutes: { not: null }, startsAt: { gt: now, lte: new Date(now.getTime() + 7 * 86_400_000) } },
    include: { student: { select: { setting: { select: { studyReminders: true } } } } },
  });
  for (const p of plans) {
    if (p.startsAt.getTime() - (p.reminderMinutes ?? 0) * 60_000 > now.getTime()) continue;
    const claimed = await prisma.studyPlan.updateMany({ where: { id: p.id, reminderSentAt: null }, data: { reminderSentAt: now } });
    if (!claimed.count || p.student.setting?.studyReminders === false) continue;
    await notify({ userIds: [p.studentId], type: "STUDY_REMINDER", title: `Time to study: ${p.title}`, body: p.notes ?? "Your planned study session is about to start.", link: "/planner", data: { studyPlanId: p.id } });
    sent.plans++;
  }

  // Calendar event reminders.
  const events = await prisma.calendarEvent.findMany({
    where: { reminderSentAt: null, reminderMinutes: { not: null }, startsAt: { gt: now, lte: new Date(now.getTime() + 7 * 86_400_000) } },
  });
  for (const e of events) {
    if (e.startsAt.getTime() - (e.reminderMinutes ?? 0) * 60_000 > now.getTime()) continue;
    const claimed = await prisma.calendarEvent.updateMany({ where: { id: e.id, reminderSentAt: null }, data: { reminderSentAt: now } });
    if (!claimed.count) continue;
    let recipients = [e.ownerId];
    if (e.courseId) {
      const enrolled = await prisma.enrollment.findMany({ where: { courseId: e.courseId, status: "ACTIVE" }, select: { studentId: true } });
      recipients = [...recipients, ...enrolled.map((x) => x.studentId)];
    }
    await notify({ userIds: recipients, type: "STUDY_REMINDER", title: `Reminder: ${e.title}`, body: e.location ?? e.description ?? null, link: "/calendar", data: { calendarEventId: e.id } });
    sent.events++;
  }

  if (sent.classes + sent.deadlines + sent.plans + sent.events > 0) logger.info({ sent }, "reminders sent");
  return sent;
}

registerJob("reminders.scan", async () => {
  await scanReminders();
});

registerJob("sessions.cleanup", async () => {
  const cutoff = new Date(Date.now() - 30 * 86_400_000);
  await prisma.refreshToken.deleteMany({ where: { OR: [{ expiresAt: { lt: cutoff } }, { revokedAt: { lt: cutoff } }] } });
  await prisma.session.deleteMany({ where: { OR: [{ expiresAt: { lt: cutoff } }, { revokedAt: { lt: cutoff } }] } });
  await prisma.passwordResetToken.deleteMany({ where: { expiresAt: { lt: cutoff } } });
  await prisma.emailVerificationToken.deleteMany({ where: { expiresAt: { lt: cutoff } } });
});
