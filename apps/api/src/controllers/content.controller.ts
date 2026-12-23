import { SOCKET_EVENTS } from "@learnova/constants";
import { lessonProgressSchema, lessonSchema, lessonUpdateSchema, moduleUpdateSchema } from "@learnova/validation";
import { prisma, type Tx } from "../lib/prisma";
import { realtime } from "../lib/realtime";
import { assertCourseAccess } from "../services/access.service";
import { completeLesson, recalculateCourseForAll, saveLessonProgress } from "../services/progress.service";
import { ApiError } from "../utils/http";
import { createRoutes } from "../utils/router";

async function loadModule(id: string) {
  const m = await prisma.module.findUnique({ where: { id } });
  if (!m) throw ApiError.notFound("Module");
  return m;
}

async function loadLesson(id: string) {
  const l = await prisma.lesson.findUnique({ where: { id }, include: { module: { select: { id: true, courseId: true, published: true } } } });
  if (!l) throw ApiError.notFound("Lesson");
  return l;
}

/** Re-number siblings 1..n after a move so positions never collide. */
async function reorder<T extends { id: string }>(items: T[], movedId: string, target: number, save: (id: string, position: number) => Promise<unknown>) {
  const others = items.filter((i) => i.id !== movedId);
  const index = Math.max(0, Math.min(others.length, target - 1));
  const ordered = [...others.slice(0, index), { id: movedId }, ...others.slice(index)];
  for (const [i, item] of ordered.entries()) await save(item.id, i + 1);
}

async function attachResources(tx: Tx, lessonId: string, fileIds: string[], courseId: string) {
  await tx.lessonResource.deleteMany({ where: { lessonId, fileId: { notIn: fileIds } } });
  if (!fileIds.length) return;
  const files = await tx.file.findMany({ where: { id: { in: fileIds }, deletedAt: null, OR: [{ courseId }, { courseId: null }] } });
  if (files.length !== fileIds.length) throw ApiError.validation({ fields: { resourceFileIds: "One or more files could not be found" } });
  const existing = new Set((await tx.lessonResource.findMany({ where: { lessonId }, select: { fileId: true } })).map((r) => r.fileId));
  for (const [i, f] of files.entries()) {
    if (existing.has(f.id)) continue;
    const type = f.mimeType.startsWith("video/") ? "VIDEO" : f.mimeType.startsWith("image/") ? "IMAGE" : "DOCUMENT";
    await tx.lessonResource.create({ data: { lessonId, fileId: f.id, title: f.originalName, type, position: i } });
  }
}

const contentChanged = async (courseId: string) => {
  await recalculateCourseForAll(courseId);
  realtime.toCourse(courseId, SOCKET_EVENTS.COURSE_UPDATED, { courseId });
};

// ---------------------------------------------------------------------------
// Modules
// ---------------------------------------------------------------------------

const m = createRoutes("/modules", "Course content");

m.patch("/:id", { summary: "Update or move a module", roles: ["ADMIN", "TEACHER"], body: moduleUpdateSchema }, async ({ params, body, user }) => {
  const mod = await loadModule(params.id);
  await assertCourseAccess(user, mod.courseId, "manage");
  const { position, ...data } = body;
  const updated = await prisma.module.update({ where: { id: params.id }, data });
  if (position !== undefined && position !== mod.position) {
    const siblings = await prisma.module.findMany({ where: { courseId: mod.courseId }, orderBy: { position: "asc" }, select: { id: true } });
    await reorder(siblings, mod.id, position, (id, p) => prisma.module.update({ where: { id }, data: { position: p } }));
  }
  if (data.published !== undefined && data.published !== mod.published) await contentChanged(mod.courseId);
  else realtime.toCourse(mod.courseId, SOCKET_EVENTS.COURSE_UPDATED, { courseId: mod.courseId });
  return prisma.module.findUniqueOrThrow({ where: { id: updated.id } });
});

m.delete("/:id", { summary: "Delete a module and its lessons", roles: ["ADMIN", "TEACHER"] }, async ({ params, user }) => {
  const mod = await loadModule(params.id);
  await assertCourseAccess(user, mod.courseId, "manage");
  await prisma.module.delete({ where: { id: params.id } });
  const rest = await prisma.module.findMany({ where: { courseId: mod.courseId }, orderBy: { position: "asc" }, select: { id: true } });
  for (const [i, r] of rest.entries()) await prisma.module.update({ where: { id: r.id }, data: { position: i + 1 } });
  await contentChanged(mod.courseId);
  return undefined;
});

m.get("/:id/lessons", { summary: "Lessons in a module" }, async ({ params, user }) => {
  const mod = await loadModule(params.id);
  await assertCourseAccess(user, mod.courseId);
  const student = user.role === "STUDENT";
  if (student && !mod.published) throw ApiError.notFound("Module");
  return prisma.lesson.findMany({
    where: { moduleId: params.id, ...(student ? { published: true } : {}) },
    orderBy: { position: "asc" },
    include: student ? { progress: { where: { studentId: user.id } } } : { _count: { select: { progress: { where: { completed: true } } } } },
  });
});

m.post("/:id/lessons", { summary: "Add a lesson to a module", roles: ["ADMIN", "TEACHER"], body: lessonSchema }, async ({ params, body, user }) => {
  const mod = await loadModule(params.id);
  await assertCourseAccess(user, mod.courseId, "manage");
  const { resourceFileIds, ...data } = body;
  const last = await prisma.lesson.findFirst({ where: { moduleId: mod.id }, orderBy: { position: "desc" }, select: { position: true } });
  const lesson = await prisma.$transaction(async (tx) => {
    const created = await tx.lesson.create({ data: { ...data, moduleId: mod.id, position: (last?.position ?? 0) + 1 } });
    await attachResources(tx, created.id, resourceFileIds, mod.courseId);
    return created;
  });
  if (lesson.published) await contentChanged(mod.courseId);
  return lesson;
});

export const modulesRouter = m.router;

// ---------------------------------------------------------------------------
// Lessons
// ---------------------------------------------------------------------------

const l = createRoutes("/lessons", "Course content");

l.get("/:id", { summary: "Lesson with content, resources and the student's progress" }, async ({ params, user }) => {
  const base = await loadLesson(params.id);
  await assertCourseAccess(user, base.module.courseId);
  const student = user.role === "STUDENT";
  if (student && (!base.published || !base.module.published)) throw ApiError.notFound("Lesson");
  const lesson = await prisma.lesson.findUniqueOrThrow({
    where: { id: params.id },
    include: {
      module: { select: { id: true, title: true, position: true, course: { select: { id: true, title: true, code: true, color: true, icon: true } } } },
      resources: { orderBy: { position: "asc" }, include: { file: { select: { id: true, originalName: true, mimeType: true, size: true } } } },
      ...(student ? { progress: { where: { studentId: user.id } } } : {}),
    },
  });
  const siblings = await prisma.lesson.findMany({
    where: { module: { courseId: base.module.courseId, ...(student ? { published: true } : {}) }, ...(student ? { published: true } : {}) },
    orderBy: [{ module: { position: "asc" } }, { position: "asc" }],
    select: { id: true, title: true },
  });
  const i = siblings.findIndex((s) => s.id === lesson.id);
  const { progress, ...rest } = lesson as typeof lesson & { progress?: unknown[] };
  return {
    ...rest,
    videoSource: lesson.videoFileId ? `/files/${lesson.videoFileId}/content` : lesson.videoUrl,
    progress: student ? (progress?.[0] ?? null) : undefined,
    previous: i > 0 ? siblings[i - 1] : null,
    next: i >= 0 && i < siblings.length - 1 ? siblings[i + 1] : null,
  };
});

l.patch("/:id", { summary: "Update, publish or move a lesson", roles: ["ADMIN", "TEACHER"], body: lessonUpdateSchema }, async ({ params, body, user }) => {
  const lesson = await loadLesson(params.id);
  await assertCourseAccess(user, lesson.module.courseId, "manage");
  const { position, moduleId, resourceFileIds, ...data } = body;
  let targetModule = lesson.moduleId;
  if (moduleId && moduleId !== lesson.moduleId) {
    const target = await loadModule(moduleId);
    if (target.courseId !== lesson.module.courseId) throw ApiError.badRequest("Lessons can only move between modules of the same course");
    targetModule = target.id;
  }
  await prisma.$transaction(async (tx) => {
    await tx.lesson.update({ where: { id: params.id }, data: { ...data, moduleId: targetModule } });
    if (resourceFileIds) await attachResources(tx, params.id, resourceFileIds, lesson.module.courseId);
  });
  if (position !== undefined || targetModule !== lesson.moduleId) {
    const siblings = await prisma.lesson.findMany({ where: { moduleId: targetModule }, orderBy: { position: "asc" }, select: { id: true } });
    const target = position ?? siblings.length;
    await reorder(siblings, params.id, target, (id, p) => prisma.lesson.update({ where: { id }, data: { position: p } }));
  }
  const affectsProgress = data.published !== undefined || data.isRequired !== undefined || data.duration !== undefined || targetModule !== lesson.moduleId;
  if (affectsProgress) await contentChanged(lesson.module.courseId);
  else realtime.toCourse(lesson.module.courseId, SOCKET_EVENTS.COURSE_UPDATED, { courseId: lesson.module.courseId, lessonId: lesson.id });
  return prisma.lesson.findUniqueOrThrow({ where: { id: params.id }, include: { resources: { orderBy: { position: "asc" } } } });
});

l.delete("/:id", { summary: "Delete a lesson", roles: ["ADMIN", "TEACHER"] }, async ({ params, user }) => {
  const lesson = await loadLesson(params.id);
  await assertCourseAccess(user, lesson.module.courseId, "manage");
  await prisma.lesson.delete({ where: { id: params.id } });
  const rest = await prisma.lesson.findMany({ where: { moduleId: lesson.moduleId }, orderBy: { position: "asc" }, select: { id: true } });
  for (const [i, r] of rest.entries()) await prisma.lesson.update({ where: { id: r.id }, data: { position: i + 1 } });
  await contentChanged(lesson.module.courseId);
  return undefined;
});

l.post("/:id/progress", { summary: "Save video progress (student heartbeat)", roles: ["STUDENT"], body: lessonProgressSchema, status: 200 }, async ({ params, body, user }) =>
  saveLessonProgress(user.id, params.id, body),
);

l.post("/:id/complete", { summary: "Mark a lesson complete", roles: ["STUDENT"], status: 200 }, async ({ params, user }) => completeLesson(user.id, params.id));

export const lessonsRouter = l.router;
