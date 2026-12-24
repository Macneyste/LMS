import { SOCKET_EVENTS } from "@learnova/constants";
import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../src/lib/prisma";
import { realtime } from "../src/lib/realtime";
import { app, as, bearer, PASSWORD, USERS } from "./helpers";

let admin: Awaited<ReturnType<typeof bearer>>;
let mehta: Awaited<ReturnType<typeof bearer>>;
let iyer: Awaited<ReturnType<typeof bearer>>;
let ananya: Awaited<ReturnType<typeof bearer>>;
let rahul: Awaited<ReturnType<typeof bearer>>;

beforeAll(async () => {
  [admin, mehta, iyer, ananya, rahul] = await Promise.all([USERS.admin, USERS.mehta, USERS.iyer, USERS.ananya, USERS.rahul].map(bearer));
});

describe("user and enrollment management", () => {
  const email = `new.student.${Date.now()}@learnova.edu`;
  let studentId: string;

  it("lets an administrator create a student who must activate before signing in", async () => {
    const created = await as(admin.token).post("/students", { firstName: "New", lastName: "Student", email, studentNumber: "stu-9001", sendInvitation: false });
    expect(created.status).toBe(201);
    studentId = created.body.data.id;
    expect(created.body.data.role).toBe("STUDENT");
    expect(created.body.data.status).toBe("INVITED");
    expect(created.body.data).not.toHaveProperty("passwordHash");

    const row = await prisma.user.findUniqueOrThrow({ where: { id: studentId } });
    expect(row.passwordHash).toBeNull();
    expect(row.email).toBe(email);

    const login = await request(app).post("/api/v1/auth/login").send({ email, password: PASSWORD, platform: "ANDROID" });
    expect(login.status).toBeGreaterThanOrEqual(400);
  });

  it("rejects a duplicate email with a field error", async () => {
    const again = await as(admin.token).post("/students", { firstName: "Copy", lastName: "Student", email, sendInvitation: false });
    expect(again.status).toBe(422);
    expect(again.body.error.details.fields.email).toBeTruthy();
  });

  it("keeps account creation for administrators", async () => {
    expect((await as(mehta.token).post("/students", { firstName: "X", lastName: "Y", email: "x.y@learnova.edu" })).status).toBe(403);
    expect((await as(ananya.token).post("/teachers", { firstName: "X", lastName: "Y", email: "x.z@learnova.edu" })).status).toBe(403);
  });

  it("enrolls the student, notifies them and shows them to the course teacher only", async () => {
    const course = await prisma.course.findFirstOrThrow({ where: { code: "DS" } });
    realtime.clearRecent();
    const enrolled = await as(admin.token).post("/enrollments", { studentId, courseId: course.id });
    expect(enrolled.status).toBe(201);
    expect(realtime.recent().some((e) => e.event === SOCKET_EVENTS.ENROLLMENT_CREATED && e.room === `user:${studentId}`)).toBe(true);

    expect((await as(admin.token).post("/enrollments", { studentId, courseId: course.id })).status).toBe(409);
    expect((await as(mehta.token).post("/enrollments", { studentId, courseId: course.id })).status).toBe(403);

    // Prof. Mehta teaches DS; Prof. Iyer does not, and the student takes no Iyer course.
    expect((await as(mehta.token).get(`/students/${studentId}`)).status).toBe(200);
    expect([403, 404]).toContain((await as(iyer.token).get(`/students/${studentId}`)).status);

    const dropped = await as(admin.token).delete(`/enrollments/${enrolled.body.data.id}`);
    expect(dropped.status).toBeLessThan(300);
    const row = await prisma.enrollment.findUniqueOrThrow({ where: { id: enrolled.body.data.id } });
    expect(row.status).toBe("DROPPED");
  });

  it("suspends and reactivates an account, ending its sessions", async () => {
    const target = await bearer(USERS.arjun);
    const suspended = await as(admin.token).patch(`/users/${target.user.id}/status`, { status: "SUSPENDED", reason: "test" });
    expect(suspended.status).toBe(200);
    expect((await as(target.token).get("/auth/me")).status).toBe(401);
    expect((await request(app).post("/api/v1/auth/login").send({ email: USERS.arjun, password: PASSWORD, platform: "ANDROID" })).status).toBeGreaterThanOrEqual(400);

    expect((await as(admin.token).patch(`/users/${target.user.id}/status`, { status: "ACTIVE" })).status).toBe(200);
    expect((await request(app).post("/api/v1/auth/login").send({ email: USERS.arjun, password: PASSWORD, platform: "ANDROID" })).status).toBe(200);
  });

  it("does not let administrators suspend themselves", async () => {
    const res = await as(admin.token).patch(`/users/${admin.user.id}/status`, { status: "SUSPENDED" });
    expect(res.status).toBe(403);
  });
});

const PDF = Buffer.from("%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n");

function upload(token: string, purpose: string, file: Buffer, filename: string, contentType: string) {
  return request(app)
    .post(`/api/v1/files?purpose=${purpose}`)
    .set("Authorization", `Bearer ${token}`)
    .attach("file", file, { filename, contentType });
}

describe("file uploads", () => {
  let fileId: string;

  it("stores a student's submission attachment and detects its real type", async () => {
    const res = await upload(ananya.token, "SUBMISSION_ATTACHMENT", PDF, "answer.pdf", "application/pdf");
    expect(res.status).toBe(201);
    expect(res.body.data.mimeType).toBe("application/pdf");
    expect(res.body.data.scanStatus).toBe("SKIPPED");
    fileId = res.body.data.id;
    const row = await prisma.file.findUniqueOrThrow({ where: { id: fileId } });
    expect(row.ownerId).toBe(ananya.user.id);
    expect(row.checksum).toMatch(/^[a-f0-9]{64}$/);
  });

  it("rejects files whose contents do not match an allowed type", async () => {
    const res = await upload(ananya.token, "AVATAR", Buffer.from("MZ not really an image"), "photo.png", "image/png");
    expect(res.status).toBe(422);
    expect(res.body.error.details.fields.file).toBeTruthy();
  });

  it("keeps course material uploads for staff", async () => {
    const res = await upload(ananya.token, "LESSON_RESOURCE", PDF, "notes.pdf", "application/pdf");
    expect(res.status).toBe(403);
  });

  it("hides a student's file from other students and serves it through a signed link", async () => {
    expect((await as(rahul.token).get(`/files/${fileId}`)).status).toBe(404);
    expect((await as(rahul.token).get(`/files/${fileId}/url`)).status).toBe(404);

    const signed = await as(ananya.token).get(`/files/${fileId}/url?download=1`);
    expect(signed.status).toBe(200);
    const url = new URL(signed.body.data.url);
    const download = await request(app).get(url.pathname + url.search);
    expect(download.status).toBe(200);
    expect(download.headers["content-type"]).toContain("application/pdf");
    expect(Buffer.from(download.body).subarray(0, 8).toString()).toBe("%PDF-1.4");

    url.searchParams.set("sig", "0".repeat(64));
    expect((await request(app).get(url.pathname + url.search)).status).toBe(403);
  });

  it("lets only the owner delete an unsubmitted file", async () => {
    expect((await as(rahul.token).delete(`/files/${fileId}`)).status).toBe(403);
    expect((await as(ananya.token).delete(`/files/${fileId}`)).status).toBeLessThan(300);
    expect((await as(ananya.token).get(`/files/${fileId}`)).status).toBe(404);
  });
});
