import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import "../src/jobs/reminders";
import { drainJobs, enqueue } from "../src/jobs/queue";
import { outbox } from "../src/lib/mailer";
import { prisma } from "../src/lib/prisma";
import { app, as, bearer, USERS } from "./helpers";

/** The end-to-end business workflows from the specification, run against the real API and database. */
let admin: Awaited<ReturnType<typeof bearer>>;
let mehta: Awaited<ReturnType<typeof bearer>>;

beforeAll(async () => {
  [admin, mehta] = await Promise.all([bearer(USERS.admin), bearer(USERS.mehta)]);
});

async function mobileLogin(email: string, password: string) {
  return request(app).post("/api/v1/auth/login").send({ email, password, platform: "ANDROID", deviceName: "workflow" });
}

describe("workflow 01: student enrollment", () => {
  const email = `workflow.student.${Date.now()}@learnova.edu`;
  const password = "Workflow#2026-strong";

  it("takes a new student from invitation to progress the teacher can see", async () => {
    // 1–2. The administrator creates the student, who is emailed an activation link.
    outbox.length = 0;
    const created = await as(admin.token).post("/students", { firstName: "Workflow", lastName: "Student", email, sendInvitation: true });
    expect(created.status).toBe(201);
    const studentId: string = created.body.data.id;
    await drainJobs();
    const invitation = outbox.find((m) => m.to === email);
    expect(invitation?.subject).toBe("Activate your Learnova account");
    const token = decodeURIComponent(/activate\?token=([^\s"&<]+)/.exec(invitation!.text)![1]);

    // 3. The student activates the account by choosing a password.
    const activated = await request(app).post("/api/v1/auth/activate").send({ token, password, confirmPassword: password });
    expect(activated.status).toBe(200);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: studentId } })).status).toBe("ACTIVE");
    expect((await request(app).post("/api/v1/auth/activate").send({ token, password, confirmPassword: password })).status).toBeGreaterThanOrEqual(400);

    // 4. The administrator enrolls the student.
    const course = await prisma.course.findFirstOrThrow({ where: { code: "DS" } });
    expect((await as(admin.token).post("/enrollments", { studentId, courseId: course.id })).status).toBe(201);

    // 5–6. The student signs in on mobile and sees the course.
    const login = await mobileLogin(email, password);
    expect(login.status).toBe(200);
    const student = as(login.body.data.accessToken);
    const courses = await student.get("/courses");
    expect(courses.body.data.map((c: { id: string }) => c.id)).toContain(course.id);

    // 7–8. The student opens a lesson and completes it.
    const detail = await student.get(`/courses/${course.id}`);
    const lesson = detail.body.data.modules.flatMap((m: { lessons: { id: string; published: boolean; isRequired: boolean }[] }) => m.lessons).find((l: { published: boolean; isRequired: boolean }) => l.published && l.isRequired);
    expect(lesson).toBeTruthy();
    expect((await student.get(`/lessons/${lesson.id}`)).status).toBe(200);
    expect((await student.post(`/lessons/${lesson.id}/complete`)).status).toBe(200);

    // 9. Progress is updated for the student.
    const progress = await student.get("/progress/courses");
    const mine = progress.body.data.find((p: { courseId: string }) => p.courseId === course.id);
    expect(mine.completedLessons).toBe(1);
    expect(mine.progress).toBeGreaterThan(0);

    // 10. The course teacher sees the same progress.
    const roster = await as(mehta.token).get(`/courses/${course.id}/students`);
    const row = roster.body.data.find((r: { student: { id: string } }) => r.student.id === studentId);
    expect(row.completedLessons).toBe(1);
    expect(row.progress).toBe(mine.progress);
  });
});

describe("workflow 06: study planner", () => {
  it("plans a session, reminds the student, completes it and records the activity", async () => {
    const ananya = await bearer(USERS.ananya);
    const student = as(ananya.token);
    const startsAt = new Date(Date.now() + 10 * 60_000);
    const endsAt = new Date(startsAt.getTime() + 45 * 60_000);

    // 1. The student creates a study session with a reminder.
    const created = await student.post("/study-plans", { title: "Workflow revision", startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(), reminderMinutes: 30 });
    expect(created.status).toBe(201);
    const planId: string = created.body.data.id;

    // 2. It appears in the calendar feed the web calendar uses.
    const from = new Date(startsAt.getTime() - 3_600_000).toISOString();
    const to = new Date(endsAt.getTime() + 3_600_000).toISOString();
    const feed = await student.get(`/calendar?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);
    expect(feed.body.data.some((i: { source: string; id: string }) => i.source === "studyPlan" && i.id === planId)).toBe(true);

    // 3. The reminder scan notifies the student once.
    await enqueue("reminders.scan", {});
    await drainJobs();
    await enqueue("reminders.scan", {});
    await drainJobs();
    expect(await prisma.notification.count({ where: { userId: ananya.user.id, type: "STUDY_REMINDER", title: "Time to study: Workflow revision" } })).toBe(1);

    // 4–5. Completing it records study activity.
    const activityBefore = await prisma.learningActivity.count({ where: { studentId: ananya.user.id, type: "STUDY_PLAN_COMPLETED" } });
    const done = await student.post(`/study-plans/${planId}/complete`);
    expect(done.status).toBe(200);
    expect(done.body.data.status).toBe("COMPLETED");
    expect(Array.isArray(done.body.data.achievements)).toBe(true);
    expect(await prisma.learningActivity.count({ where: { studentId: ananya.user.id, type: "STUDY_PLAN_COMPLETED" } })).toBe(activityBefore + 1);

    // Completing twice changes nothing.
    await student.post(`/study-plans/${planId}/complete`);
    expect(await prisma.learningActivity.count({ where: { studentId: ananya.user.id, type: "STUDY_PLAN_COMPLETED" } })).toBe(activityBefore + 1);
  });
});

describe("workflow 07: access control", () => {
  it("revokes a deactivated user's sessions and restores access on reactivation", async () => {
    const priya = await bearer(USERS.priya);
    expect((await as(priya.token).get("/progress")).status).toBe(200);

    // 1–2. Deactivation revokes every session.
    expect((await as(admin.token).patch(`/users/${priya.user.id}/status`, { status: "INACTIVE", reason: "workflow test" })).status).toBe(200);
    expect(await prisma.session.count({ where: { userId: priya.user.id, revokedAt: null } })).toBe(0);

    // 3–4. Protected requests, refreshes and new sign-ins are refused.
    expect((await as(priya.token).get("/progress")).status).toBe(401);
    expect((await as(priya.token).get(`/students/${priya.user.id}/grades`)).status).toBe(401);
    expect((await request(app).post("/api/v1/auth/refresh").send({ refreshToken: priya.refreshToken })).status).toBe(401);
    expect((await mobileLogin(USERS.priya, "Learnova@123")).status).toBeGreaterThanOrEqual(400);

    // 5. Reactivation lets the user sign in again.
    expect((await as(admin.token).patch(`/users/${priya.user.id}/status`, { status: "ACTIVE" })).status).toBe(200);
    const again = await mobileLogin(USERS.priya, "Learnova@123");
    expect(again.status).toBe(200);
    expect((await as(again.body.data.accessToken).get("/progress")).status).toBe(200);
  });
});
