import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../src/lib/prisma";
import { as, bearer, USERS } from "./helpers";

let admin: Awaited<ReturnType<typeof bearer>>;
let mehta: Awaited<ReturnType<typeof bearer>>;
let ananya: Awaited<ReturnType<typeof bearer>>;
let rahulId: string;

beforeAll(async () => {
  [admin, mehta, ananya] = await Promise.all([bearer(USERS.admin), bearer(USERS.mehta), bearer(USERS.ananya)]);
  rahulId = (await prisma.user.findUniqueOrThrow({ where: { email: USERS.rahul } })).id;
});

describe("role-based access", () => {
  it("rejects unauthenticated requests", async () => {
    const res = await as("not-a-token").get("/courses");
    expect(res.status).toBe(401);
  });

  it("keeps administration routes for administrators", async () => {
    expect((await as(ananya.token).get("/users")).status).toBe(403);
    expect((await as(mehta.token).get("/users")).status).toBe(403);
    expect((await as(admin.token).get("/users")).status).toBe(200);
    expect((await as(mehta.token).get("/settings/system")).status).toBe(403);
    expect((await as(mehta.token).get("/audit-logs")).status).toBe(403);
  });

  it("never lets a user change their own role", async () => {
    const self = await as(admin.token).patch(`/users/${admin.user.id}`, { role: "STUDENT" });
    expect(self.status).toBe(403);
    const profile = await as(ananya.token).patch("/profile", { role: "ADMIN", firstName: "Ananya" });
    expect(profile.status).toBe(200);
    expect(profile.body.data.role).toBe("STUDENT");
    const stored = await prisma.user.findUniqueOrThrow({ where: { id: ananya.user.id } });
    expect(stored.role).toBe("STUDENT");
  });

  it("does not accept role values from a client when creating accounts as a non-admin", async () => {
    const res = await as(mehta.token).post("/users", { email: "new.person@learnova.edu", firstName: "New", lastName: "Person", role: "ADMIN" });
    expect(res.status).toBe(403);
  });

  it("stops students reading another student's private records", async () => {
    for (const path of ["grades", "attendance", "progress", "courses"]) {
      const res = await as(ananya.token).get(`/students/${rahulId}/${path}`);
      expect([403, 404]).toContain(res.status);
    }
    const gpa = await as(ananya.token).get(`/grades/gpa?studentId=${rahulId}`);
    expect(gpa.status).toBe(200);
    expect(gpa.body.data).toEqual((await as(ananya.token).get("/grades/gpa")).body.data);
  });

  it("stops students changing grades or attendance", async () => {
    const grade = await prisma.grade.findFirstOrThrow({ where: { submission: { studentId: ananya.user.id } } });
    expect((await as(ananya.token).patch(`/grades/${grade.id}`, { marks: 100 })).status).toBe(403);
    const mark = await prisma.attendance.findFirstOrThrow({ where: { studentId: ananya.user.id } });
    expect((await as(ananya.token).patch(`/attendance/${mark.id}`, { status: "PRESENT" })).status).toBe(403);
    expect((await as(ananya.token).post("/attendance/bulk", { liveClassId: mark.liveClassId, records: [{ studentId: ananya.user.id, status: "PRESENT" }] })).status).toBe(403);
  });

  it("keeps teachers out of courses they are not assigned to", async () => {
    const assigned = (await prisma.courseTeacher.findMany({ where: { teacherId: mehta.user.id } })).map((c) => c.courseId);
    const other = await prisma.course.findFirstOrThrow({ where: { id: { notIn: assigned } } });
    expect((await as(mehta.token).get(`/courses/${other.id}`)).status).toBe(403);
    expect((await as(mehta.token).get(`/courses/${other.id}/students`)).status).toBe(403);
    expect((await as(mehta.token).post(`/courses/${other.id}/modules`, { title: "Intrusion" })).status).toBe(403);
    const list = await as(mehta.token).get("/courses");
    expect(list.body.data.every((c: { id: string }) => assigned.includes(c.id))).toBe(true);

    const otherClass = await prisma.liveClass.findFirstOrThrow({ where: { courseId: other.id } });
    expect((await as(mehta.token).get(`/attendance/classes/${otherClass.id}`)).status).toBe(403);
    const otherGrades = await as(mehta.token).get(`/grades?courseId=${other.id}`);
    expect(otherGrades.body.data ?? []).toHaveLength(0);

    const queue = await as(mehta.token).get("/submissions?pageSize=100");
    expect(queue.status).toBe(200);
    expect(queue.body.data.every((s: { course: { id: string }; status: string }) => assigned.includes(s.course.id) && s.status === "SUBMITTED")).toBe(true);
    expect((await as(mehta.token).get(`/submissions?courseId=${other.id}`)).body.data).toHaveLength(0);
    expect((await as(ananya.token).get("/submissions")).status).toBe(403);

    // A shared student's records are limited to the teacher's own courses.
    const ananyaCourses = (await prisma.enrollment.findMany({ where: { studentId: ananya.user.id } })).map((e) => e.courseId);
    expect(ananyaCourses.some((id) => !assigned.includes(id))).toBe(true);
    const progress = await as(mehta.token).get(`/students/${ananya.user.id}/progress`);
    expect(progress.status).toBe(200);
    expect(progress.body.data.courses.every((c: { courseId: string }) => assigned.includes(c.courseId))).toBe(true);
    const gradeCourses = await as(mehta.token).get(`/grades/courses?studentId=${ananya.user.id}`);
    expect(gradeCourses.body.data.every((c: { courseId: string }) => assigned.includes(c.courseId))).toBe(true);
    const gpa = await as(mehta.token).get(`/students/${ananya.user.id}/grades`);
    expect(gpa.body.data.courses.every((c: { courseId: string }) => assigned.includes(c.courseId))).toBe(true);
    const att = await as(mehta.token).get(`/students/${ananya.user.id}/attendance`);
    expect(att.body.data.byCourse.every((c: { course: { id: string } }) => assigned.includes(c.course.id))).toBe(true);
  });

  it("only shows students their own unpublished-free grades", async () => {
    const res = await as(ananya.token).get("/grades?pageSize=100");
    expect(res.status).toBe(200);
    expect(res.body.data.every((g: { publishedAt: string | null; student: { id: string } }) => g.publishedAt && g.student.id === ananya.user.id)).toBe(true);
  });

  it("validates input with field errors", async () => {
    const res = await as(admin.token).post("/courses", { title: "", code: "bad code!" });
    expect(res.status).toBe(422);
    expect(res.body.error.details.fields).toHaveProperty("code");
  });
});
