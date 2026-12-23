import { SOCKET_EVENTS } from "@learnova/constants";
import { beforeAll, describe, expect, it } from "vitest";
import { drainJobs } from "../src/jobs/queue";
import { prisma } from "../src/lib/prisma";
import { realtime } from "../src/lib/realtime";
import { as, bearer, USERS } from "./helpers";

let admin: Awaited<ReturnType<typeof bearer>>;
let mehta: Awaited<ReturnType<typeof bearer>>;
let ananya: Awaited<ReturnType<typeof bearer>>;

beforeAll(async () => {
  [admin, mehta, ananya] = await Promise.all([bearer(USERS.admin), bearer(USERS.mehta), bearer(USERS.ananya)]);
});

describe("reference dashboard values", () => {
  it("computes the student dashboard from records", async () => {
    const res = await as(ananya.token).get("/dashboard/student");
    expect(res.status).toBe(200);
    const { stats, progress } = res.body.data;
    expect(progress).toMatchObject({ overall: 72, completed: 72, inProgress: 20, notStarted: 8, totalLessons: 125, completedLessons: 90 });
    expect(stats.gpa).toBe(8.6);
    expect(stats.gpaLabel).toBe("Excellent");
    expect(stats.attendanceRate).toBe(92);
    expect(stats.currentStreak).toBe(12);
  });

  it("reports per-course grades and progress", async () => {
    const gpa = await as(ananya.token).get("/grades/gpa");
    const byCode = Object.fromEntries(gpa.body.data.courses.map((c: { code: string; gradePoints: number; gradeLetter: string }) => [c.code, [c.gradePoints, c.gradeLetter]]));
    expect(byCode).toMatchObject({ DS: [9.2, "A"], DB: [8.1, "B+"], OS: [8.8, "A-"], CN: [7.4, "B"] });
    const progress = await as(ananya.token).get("/progress/courses");
    const pct = Object.fromEntries(progress.body.data.map((c: { code: string; progress: number }) => [c.code, c.progress]));
    expect(pct).toMatchObject({ DS: 75, DB: 60, OS: 40, CN: 20 });
  });

  it("counts attendance with late as attended", async () => {
    const res = await as(ananya.token).get("/attendance/summary");
    expect(res.body.data).toMatchObject({ present: 23, absent: 2, total: 25, rate: 92 });
  });
});

describe("assignment workflow", () => {
  it("publishes, submits, grades and updates the student's GPA", async () => {
    const course = await prisma.course.findFirstOrThrow({ where: { code: "DS" } });
    realtime.clearRecent();

    const created = await as(mehta.token).post("/assignments", {
      courseId: course.id,
      title: "Workflow test assignment",
      maximumMarks: 50,
      dueDate: new Date(Date.now() + 3 * 86400000).toISOString(),
      priority: "HIGH",
      publish: true,
    });
    expect(created.status).toBe(201);
    const assignmentId = created.body.data.id;
    expect(realtime.recent().some((e) => e.event === SOCKET_EVENTS.ASSIGNMENT_CREATED)).toBe(true);
    await drainJobs();
    expect(await prisma.notification.count({ where: { userId: ananya.user.id, type: "ASSIGNMENT", title: { contains: "Workflow test" } } })).toBe(1);

    const draft = await as(ananya.token).post(`/assignments/${assignmentId}/submit`, { answerText: "Draft", submit: false, progressPercentage: 40 });
    expect(draft.status).toBe(200);
    expect(draft.body.data.status).toBe("DRAFT");

    const submitted = await as(ananya.token).post(`/assignments/${assignmentId}/submit`, { answerText: "My final answer", submit: true });
    expect(submitted.status).toBe(200);
    expect(submitted.body.data.status).toBe("SUBMITTED");
    expect(realtime.recent().some((e) => e.event === SOCKET_EVENTS.ASSIGNMENT_SUBMITTED)).toBe(true);
    expect((await as(ananya.token).post(`/assignments/${assignmentId}/submit`, { answerText: "again", submit: true })).status).toBe(409);

    const before = (await as(ananya.token).get("/grades/gpa")).body.data.gpa;
    const tooHigh = await as(mehta.token).post(`/submissions/${submitted.body.data.id}/grade`, { marks: 60 });
    expect(tooHigh.status).toBe(422);

    const graded = await as(mehta.token).post(`/submissions/${submitted.body.data.id}/grade`, { marks: 25, feedback: "Half way there" });
    expect(graded.status).toBe(200);
    expect(graded.body.data).toMatchObject({ percentage: 50, gradeLetter: "D", gradePoints: 5, publishedAt: null });

    // Unpublished grades stay hidden from the student and out of the GPA.
    const hidden = await as(ananya.token).get(`/assignments/${assignmentId}`);
    expect(hidden.body.data.submission.grade).toBeNull();
    expect((await as(ananya.token).get("/grades/gpa")).body.data.gpa).toBe(before);

    const published = await as(mehta.token).post(`/grades/${graded.body.data.id}/publish`);
    expect(published.body.data.published).toBe(1);
    expect(realtime.recent().some((e) => e.event === SOCKET_EVENTS.ASSIGNMENT_GRADED)).toBe(true);
    const after = (await as(ananya.token).get("/grades/gpa")).body.data.gpa;
    expect(after).toBeLessThan(before);

    const updated = await as(mehta.token).patch(`/grades/${graded.body.data.id}`, { marks: 45, reason: "Re-marked" });
    expect(updated.body.data.gradeLetter).toBe("A");
    const history = await as(mehta.token).get(`/grades/${graded.body.data.id}/history`);
    expect(history.body.data.map((h: { action: string }) => h.action)).toEqual(expect.arrayContaining(["CREATED", "PUBLISHED", "UPDATED"]));

    // Restore the reference figures for other tests.
    await prisma.assignment.delete({ where: { id: assignmentId } });
    expect((await as(ananya.token).get("/grades/gpa")).body.data.gpa).toBe(before);
  });
});

describe("attendance workflow", () => {
  it("lets the assigned teacher take and correct attendance", async () => {
    const course = await prisma.course.findFirstOrThrow({ where: { code: "DS" } });
    const now = Date.now();
    const created = await as(mehta.token).post("/live-classes", { courseId: course.id, title: "Attendance check", startTime: new Date(now - 30 * 60000).toISOString(), endTime: new Date(now + 30 * 60000).toISOString() });
    expect(created.status).toBe(201);
    const classId = created.body.data.id;

    const roster = await as(mehta.token).get(`/attendance/classes/${classId}`);
    const students = roster.body.data.roster.map((r: { student: { id: string } }) => r.student.id);
    expect(students).toContain(ananya.user.id);

    const bulk = await as(mehta.token).post("/attendance/bulk", { liveClassId: classId, records: students.map((id: string) => ({ studentId: id, status: id === ananya.user.id ? "LATE" : "PRESENT" })) });
    expect(bulk.status).toBe(200);
    const mine = await prisma.attendance.findUniqueOrThrow({ where: { studentId_liveClassId: { studentId: ananya.user.id, liveClassId: classId } } });
    expect(mine.status).toBe("LATE");

    const fixed = await as(mehta.token).patch(`/attendance/${mine.id}`, { status: "PRESENT" });
    expect(fixed.body.data.status).toBe("PRESENT");

    const outsider = await prisma.user.findFirstOrThrow({ where: { role: "STUDENT", enrollments: { none: { courseId: course.id } } } }).catch(() => null);
    if (outsider) expect((await as(mehta.token).post("/attendance", { liveClassId: classId, studentId: outsider.id, status: "PRESENT" })).status).toBe(422);

    await prisma.liveClass.delete({ where: { id: classId } });
  });
});

describe("planner and achievements", () => {
  it("completing a goal reports a celebration", async () => {
    const goal = await as(ananya.token).post("/study-goals", { title: "Read three chapters", targetValue: 3, unit: "chapters" });
    expect(goal.status).toBe(201);
    const done = await as(ananya.token).patch(`/study-goals/${goal.body.data.id}`, { currentValue: 3 });
    expect(done.body.data).toMatchObject({ status: "COMPLETED", progress: 100, celebrate: true });
    await as(ananya.token).delete(`/study-goals/${goal.body.data.id}`);
  });

  it("merges live classes into the planner day view", async () => {
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    const res = await as(ananya.token).get(`/study-plans?date=${today}`);
    expect(res.status).toBe(200);
    expect(res.body.data.some((x: { source: string }) => x.source === "liveClass" || x.source === "plan")).toBe(true);
  });
});

describe("messaging", () => {
  it("delivers a direct message with read receipts", async () => {
    const open = await as(ananya.token).post("/conversations", { participantId: mehta.user.id });
    expect(open.status).toBe(201);
    const conversationId = open.body.data.id;
    realtime.clearRecent();
    const sent = await as(ananya.token).post(`/conversations/${conversationId}/messages`, { body: "Hello professor", clientId: "c-1" });
    expect(sent.status).toBe(201);
    expect(sent.body.data.clientId).toBe("c-1");
    expect(realtime.recent().some((e) => e.event === SOCKET_EVENTS.MESSAGE_RECEIVED && e.room === `user:${mehta.user.id}`)).toBe(true);
    const read = await as(mehta.token).post(`/conversations/${conversationId}/read`);
    expect(read.body.data.read).toBeGreaterThan(0);
    expect(realtime.recent().some((e) => e.event === SOCKET_EVENTS.MESSAGE_READ)).toBe(true);
  });

  it("refuses conversations the user is not part of", async () => {
    const other = await prisma.conversation.findFirstOrThrow({ where: { participants: { none: { userId: ananya.user.id } } } });
    expect((await as(ananya.token).get(`/conversations/${other.id}/messages`)).status).toBe(404);
  });
});

describe("reports", () => {
  it("exports CSV, Excel and PDF", async () => {
    for (const [format, type] of [["csv", "text/csv"], ["xlsx", "spreadsheetml"], ["pdf", "application/pdf"]] as const) {
      const res = await as(admin.token).get(`/reports/export?report=courses&format=${format}`).buffer(true).parse((r, cb) => {
        const chunks: Buffer[] = [];
        r.on("data", (c: Buffer) => chunks.push(c));
        r.on("end", () => cb(null, Buffer.concat(chunks)));
      });
      expect(res.status).toBe(200);
      expect(res.headers["content-type"]).toContain(type);
      expect((res.body as Buffer).length).toBeGreaterThan(100);
    }
  });

  it("limits teacher reports to their courses", async () => {
    const res = await as(mehta.token).get("/reports/courses");
    const assigned = await prisma.courseTeacher.count({ where: { teacherId: mehta.user.id } });
    expect(res.body.data.rows).toHaveLength(assigned);
  });
});
