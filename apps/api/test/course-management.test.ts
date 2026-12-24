import { beforeAll, describe, expect, it } from "vitest";
import { as, bearer, USERS } from "./helpers";

let admin: Awaited<ReturnType<typeof bearer>>;
let mehta: Awaited<ReturnType<typeof bearer>>;
let iyer: Awaited<ReturnType<typeof bearer>>;
let rahul: Awaited<ReturnType<typeof bearer>>;
let priya: Awaited<ReturnType<typeof bearer>>;

beforeAll(async () => {
  [admin, mehta, iyer, rahul, priya] = await Promise.all([USERS.admin, USERS.mehta, USERS.iyer, USERS.rahul, USERS.priya].map(bearer));
});

describe("course management", () => {
  const code = `CM-${Date.now().toString(36).toUpperCase()}`;
  let courseId: string;
  let firstModule: string;
  let secondModule: string;
  let publishedLesson: string;
  let draftLesson: string;

  it("lets only an administrator create a course, with unique codes", async () => {
    expect((await as(mehta.token).post("/courses", { title: "Teacher made", code: `${code}-T` })).status).toBe(403);

    const created = await as(admin.token).post("/courses", { title: "Course Management Check", code, description: "Created by the course management test", credits: 3, teacherIds: [iyer.user.id] });
    expect(created.status).toBe(201);
    courseId = created.body.data.id;
    expect(created.body.data.status).toBe("DRAFT");

    const again = await as(admin.token).post("/courses", { title: "Copy", code });
    expect(again.status).toBe(422);
    expect(again.body.error.details.fields).toHaveProperty("code");
  });

  it("lets the assigned teacher build modules and lessons, and keeps others out", async () => {
    expect((await as(mehta.token).post(`/courses/${courseId}/modules`, { title: "Intrusion" })).status).toBe(403);

    const one = await as(iyer.token).post(`/courses/${courseId}/modules`, { title: "Getting started" });
    const two = await as(iyer.token).post(`/courses/${courseId}/modules`, { title: "Going further" });
    expect([one.status, two.status]).toEqual([201, 201]);
    firstModule = one.body.data.id;
    secondModule = two.body.data.id;

    const lesson = await as(iyer.token).post(`/modules/${firstModule}/lessons`, { title: "Welcome", content: "Read this first.", published: true });
    const draft = await as(iyer.token).post(`/modules/${firstModule}/lessons`, { title: "Not ready yet" });
    expect([lesson.status, draft.status]).toEqual([201, 201]);
    publishedLesson = lesson.body.data.id;
    draftLesson = draft.body.data.id;

    expect((await as(iyer.token).patch(`/modules/${secondModule}`, { position: 1 })).status).toBe(200);
    const modules = await as(iyer.token).get(`/courses/${courseId}/modules`);
    expect(modules.body.data.map((m: { id: string }) => m.id)).toEqual([secondModule, firstModule]);
  });

  it("adds and removes teacher assignments", async () => {
    const assigned = await as(admin.token).post(`/courses/${courseId}/teachers`, { teacherIds: [iyer.user.id, mehta.user.id], primaryTeacherId: iyer.user.id });
    expect(assigned.status).toBe(200);
    expect((await as(mehta.token).get(`/courses/${courseId}/modules`)).status).toBe(200);

    expect((await as(admin.token).post(`/courses/${courseId}/teachers`, { teacherIds: [iyer.user.id] })).status).toBe(200);
    expect((await as(mehta.token).get(`/courses/${courseId}/modules`)).status).toBe(403);
    expect((await as(mehta.token).post(`/courses/${courseId}/teachers`, { teacherIds: [mehta.user.id] })).status).toBe(403);
  });

  it("hides draft courses and unpublished content from enrolled students", async () => {
    expect((await as(admin.token).post("/enrollments", { studentId: rahul.user.id, courseId })).status).toBe(201);
    expect((await as(rahul.token).get(`/courses/${courseId}`)).status).toBe(403);
    const listed = await as(rahul.token).get("/courses?pageSize=100");
    expect(listed.body.data.some((c: { id: string }) => c.id === courseId)).toBe(false);

    const published = await as(admin.token).post(`/courses/${courseId}/publish`, { published: true });
    expect(published.body.data.status).toBe("PUBLISHED");
    expect((await as(rahul.token).get(`/courses/${courseId}`)).status).toBe(200);

    // Modules start unpublished, so the student sees nothing until the teacher publishes one.
    expect((await as(rahul.token).get(`/courses/${courseId}/modules`)).body.data).toEqual([]);
    expect((await as(rahul.token).get(`/lessons/${publishedLesson}`)).status).toBe(404);

    expect((await as(iyer.token).patch(`/modules/${firstModule}`, { published: true })).status).toBe(200);
    const visible = await as(rahul.token).get(`/courses/${courseId}/modules`);
    expect(visible.body.data.map((m: { id: string }) => m.id)).toEqual([firstModule]);
    expect(visible.body.data[0].lessons.map((l: { id: string }) => l.id)).toEqual([publishedLesson]);
    expect((await as(rahul.token).get(`/lessons/${publishedLesson}`)).status).toBe(200);
    expect((await as(rahul.token).get(`/lessons/${draftLesson}`)).status).toBe(404);

    expect((await as(rahul.token).post(`/courses/${courseId}/modules`, { title: "Student module" })).status).toBe(403);
    expect((await as(rahul.token).patch(`/lessons/${publishedLesson}`, { title: "Renamed by a student" })).status).toBe(403);
  });

  it("reports lesson completion to staff only", async () => {
    expect((await as(rahul.token).post(`/lessons/${publishedLesson}/complete`)).status).toBe(200);
    const completion = await as(iyer.token).get(`/courses/${courseId}/completion`);
    expect(completion.status).toBe(200);
    expect((await as(rahul.token).get(`/courses/${courseId}/completion`)).status).toBe(403);
  });

  it("archives instead of deleting a course that has records", async () => {
    expect((await as(admin.token).delete(`/courses/${courseId}`)).status).toBe(409);

    const archived = await as(admin.token).post(`/courses/${courseId}/archive`);
    expect(archived.status).toBe(200);
    expect(archived.body.data.status).toBe("ARCHIVED");

    expect((await as(admin.token).post("/enrollments", { studentId: priya.user.id, courseId })).status).toBe(400);
    expect((await as(rahul.token).get(`/courses/${courseId}`)).status).toBe(200);
  });

  it("deletes an empty course", async () => {
    const empty = await as(admin.token).post("/courses", { title: "Empty course", code: `${code}-E` });
    expect(empty.status).toBe(201);
    expect((await as(admin.token).delete(`/courses/${empty.body.data.id}`)).status).toBe(204);
    expect((await as(admin.token).get(`/courses/${empty.body.data.id}`)).status).toBe(404);
  });
});
