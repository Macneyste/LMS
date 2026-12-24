import { z } from "zod";
import { SOCKET_EVENTS } from "@learnova/constants";
import { categorySchema, courseListQuery, courseSchema, courseTeachersSchema, courseUpdateSchema, moduleSchema, publishCourseSchema } from "@learnova/validation";
import type { Prisma } from "../generated/prisma/client";
import { prisma } from "../lib/prisma";
import { realtime } from "../lib/realtime";
import { assertCourseAccess, courseScope } from "../services/access.service";
import { attendanceSummary } from "../services/attendance.service";
import { audit } from "../services/audit.service";
import { notify } from "../services/notification.service";
import { countedLesson, recalculateCourseForAll } from "../services/progress.service";
import { assetUrl, teacherLabel, userSummary, userSummarySelect } from "../services/serializers";
import { ApiError } from "../utils/http";
import { createRoutes, page } from "../utils/router";

const r = createRoutes("/courses", "Courses");

const teacherInclude = {
  teachers: {
    orderBy: [{ isPrimary: "desc" }, { assignedAt: "asc" }],
    include: { teacher: { select: userSummarySelect } },
  },
} satisfies Prisma.CourseInclude;

type CourseWithTeachers = Prisma.CourseGetPayload<{ include: typeof teacherInclude & { category: true } }>;

function serializeCourse(c: CourseWithTeachers) {
  const { teachers, ...rest } = c;
  return {
    ...rest,
    thumbnailUrl: assetUrl(c.thumbnailUrl),
    teachers: teachers.map((t) => ({ ...userSummary(t.teacher), isPrimary: t.isPrimary })),
    teacherName: teachers[0] ? teacherLabel(teachers[0].teacher) : null,
  };
}

function orderFor(sort?: string, order: "asc" | "desc" = "asc"): Prisma.CourseOrderByWithRelationInput[] {
  if (sort === "createdAt") return [{ createdAt: order }];
  if (sort === "code") return [{ code: order }];
  if (sort === "status") return [{ status: order }, { title: "asc" }];
  return [{ title: "asc" }];
}

r.get("/", { summary: "List courses visible to the signed-in user", query: courseListQuery }, async ({ query, user }) => {
  const scope = await courseScope(user);
  const where: Prisma.CourseWhereInput = {
    AND: [
      scope,
      query.status ? { status: query.status } : {},
      query.categoryId ? { categoryId: query.categoryId } : {},
      query.teacherId && user.role === "ADMIN" ? { teachers: { some: { teacherId: query.teacherId } } } : {},
      query.search
        ? { OR: [{ title: { contains: query.search, mode: "insensitive" } }, { code: { contains: query.search, mode: "insensitive" } }, { description: { contains: query.search, mode: "insensitive" } }] }
        : {},
    ],
  };
  const [rows, total] = await Promise.all([
    prisma.course.findMany({
      where,
      orderBy: user.role === "STUDENT" ? [{ enrollments: { _count: "desc" } }, { title: "asc" }] : orderFor(query.sort, query.order),
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: {
        ...teacherInclude,
        category: true,
        _count: { select: { enrollments: { where: { status: { not: "DROPPED" } } }, modules: true } },
        ...(user.role === "STUDENT"
          ? {
              courseProgress: { where: { studentId: user.id } },
              enrollments: { where: { studentId: user.id }, select: { status: true, enrolledAt: true, completedAt: true } },
            }
          : { courseProgress: { select: { progressPercentage: true } } }),
      },
    }),
    prisma.course.count({ where }),
  ]);

  const data = rows.map((c) => {
    const base = serializeCourse(c as unknown as CourseWithTeachers);
    const counts = (c as unknown as { _count: { enrollments: number; modules: number } })._count;
    if (user.role === "STUDENT") {
      const p = (c as unknown as { courseProgress: { progressPercentage: number; completedLessons: number; totalLessons: number; lastLessonId: string | null }[] }).courseProgress[0];
      const e = (c as unknown as { enrollments: { status: string; enrolledAt: Date; completedAt: Date | null }[] }).enrollments[0];
      return {
        ...base,
        studentCount: counts.enrollments,
        enrollment: e ?? null,
        progress: p?.progressPercentage ?? 0,
        completedLessons: p?.completedLessons ?? 0,
        totalLessons: p?.totalLessons ?? 0,
        lastLessonId: p?.lastLessonId ?? null,
      };
    }
    const progress = (c as unknown as { courseProgress: { progressPercentage: number }[] }).courseProgress;
    const avg = progress.length ? Math.round(progress.reduce((s, p) => s + p.progressPercentage, 0) / progress.length) : 0;
    return { ...base, studentCount: counts.enrollments, moduleCount: counts.modules, averageProgress: avg };
  });
  return page(data, total, query);
});

r.post("/", { summary: "Create a course", roles: ["ADMIN"], body: courseSchema }, async ({ body, user, req }) => {
  const { teacherIds, ...data } = body;
  if (await prisma.course.findUnique({ where: { code: data.code } })) throw ApiError.validation({ fields: { code: "This course code is already used" } });
  const teachers = teacherIds.length ? await prisma.user.findMany({ where: { id: { in: teacherIds }, role: "TEACHER", deletedAt: null }, select: { id: true } }) : [];
  if (teachers.length !== teacherIds.length) throw ApiError.validation({ fields: { teacherIds: "Choose valid teacher accounts" } });
  const course = await prisma.course.create({
    data: {
      ...data,
      startDate: data.startDate ? new Date(data.startDate) : null,
      endDate: data.endDate ? new Date(data.endDate) : null,
      createdById: user.id,
      teachers: { create: teacherIds.map((teacherId, i) => ({ teacherId, isPrimary: i === 0, assignedById: user.id })) },
    },
    include: { ...teacherInclude, category: true },
  });
  await audit({ actorId: user.id, action: "course.created", entityType: "Course", entityId: course.id, metadata: { code: course.code }, req });
  return serializeCourse(course);
});

const averageOf = (rows: { progressPercentage: number }[]) => (rows.length ? Math.round(rows.reduce((t, p) => t + p.progressPercentage, 0) / rows.length) : 0);

r.get("/:id", { summary: "Course details with modules and lessons" }, async ({ params, user }) => {
  await assertCourseAccess(user, params.id);
  const student = user.role === "STUDENT";
  const course = await prisma.course.findUniqueOrThrow({
    where: { id: params.id },
    include: {
      ...teacherInclude,
      category: true,
      _count: { select: { enrollments: { where: { status: { not: "DROPPED" } } }, assignments: true, liveClasses: true, resources: true } },
      modules: {
        where: student ? { published: true } : {},
        orderBy: { position: "asc" },
        include: {
          lessons: {
            where: student ? { published: true } : {},
            orderBy: { position: "asc" },
            select: {
              id: true,
              title: true,
              description: true,
              duration: true,
              position: true,
              published: true,
              isRequired: true,
              videoUrl: true,
              videoFileId: true,
              ...(student ? { progress: { where: { studentId: user.id }, select: { progressPercentage: true, completed: true, lastPosition: true, updatedAt: true } } } : {}),
              ...(!student ? { _count: { select: { progress: { where: { completed: true } } } } } : {}),
            },
          },
        },
      },
      courseProgress: student
        ? { where: { studentId: user.id } }
        : { where: { student: { enrollments: { some: { courseId: params.id, status: { not: "DROPPED" } } } } }, select: { progressPercentage: true } },
    },
  });
  const { modules, _count, ...rest } = course as typeof course & { courseProgress?: { progressPercentage: number; completedLessons: number; totalLessons: number; lastLessonId: string | null }[] };
  const progress = (course as { courseProgress?: { progressPercentage: number; completedLessons: number; totalLessons: number; lastLessonId: string | null }[] }).courseProgress?.[0];
  return {
    ...serializeCourse(rest as unknown as CourseWithTeachers),
    counts: { students: _count.enrollments, assignments: _count.assignments, liveClasses: _count.liveClasses, resources: _count.resources },
    progress: student ? (progress ?? { progressPercentage: 0, completedLessons: 0, totalLessons: 0, lastLessonId: null }) : undefined,
    ...(student ? {} : { averageProgress: averageOf((course as { courseProgress?: { progressPercentage: number }[] }).courseProgress ?? []) }),
    modules: modules.map((m) => ({
      ...m,
      lessons: m.lessons.map((l) => {
        const lp = (l as { progress?: { progressPercentage: number; completed: boolean; lastPosition: number; updatedAt: Date }[] }).progress?.[0];
        const completions = (l as { _count?: { progress: number } })._count?.progress;
        const { progress: _p, _count: _c, ...lesson } = l as typeof l & { progress?: unknown; _count?: unknown };
        return { ...lesson, ...(student ? { progress: lp ?? null } : { completions: completions ?? 0 }) };
      }),
    })),
  };
});

r.patch("/:id", { summary: "Update a course", roles: ["ADMIN"], body: courseUpdateSchema }, async ({ params, body, user, req }) => {
  const existing = await prisma.course.findUnique({ where: { id: params.id } });
  if (!existing) throw ApiError.notFound("Course");
  if (body.code && body.code !== existing.code && (await prisma.course.findUnique({ where: { code: body.code } }))) {
    throw ApiError.validation({ fields: { code: "This course code is already used" } });
  }
  const course = await prisma.course.update({
    where: { id: params.id },
    data: {
      ...body,
      startDate: body.startDate === undefined ? undefined : body.startDate ? new Date(body.startDate) : null,
      endDate: body.endDate === undefined ? undefined : body.endDate ? new Date(body.endDate) : null,
    },
    include: { ...teacherInclude, category: true },
  });
  realtime.toCourse(course.id, SOCKET_EVENTS.COURSE_UPDATED, { courseId: course.id });
  await audit({ actorId: user.id, action: "course.updated", entityType: "Course", entityId: course.id, metadata: { fields: Object.keys(body) }, req });
  return serializeCourse(course);
});

r.delete("/:id", { summary: "Delete a course that has no enrollments (archive it otherwise)", roles: ["ADMIN"] }, async ({ params, user, req }) => {
  const course = await prisma.course.findUnique({ where: { id: params.id }, include: { _count: { select: { enrollments: true, assignments: true } } } });
  if (!course) throw ApiError.notFound("Course");
  if (course._count.enrollments > 0 || course._count.assignments > 0) {
    throw ApiError.conflict("This course has enrollments or assignments. Archive it instead so academic records are kept.");
  }
  await prisma.course.delete({ where: { id: params.id } });
  await audit({ actorId: user.id, action: "course.deleted", entityType: "Course", entityId: params.id, metadata: { code: course.code }, req });
  return undefined;
});

r.post("/:id/publish", { summary: "Publish or unpublish a course", roles: ["ADMIN"], body: publishCourseSchema, status: 200 }, async ({ params, body, user, req }) => {
  const existing = await prisma.course.findUnique({ where: { id: params.id } });
  if (!existing) throw ApiError.notFound("Course");
  const course = await prisma.course.update({
    where: { id: params.id },
    data: body.published ? { status: "PUBLISHED", publishedAt: existing.publishedAt ?? new Date(), archivedAt: null } : { status: "DRAFT" },
    include: { ...teacherInclude, category: true },
  });
  realtime.toCourse(course.id, SOCKET_EVENTS.COURSE_UPDATED, { courseId: course.id, status: course.status });
  await audit({ actorId: user.id, action: body.published ? "course.published" : "course.unpublished", entityType: "Course", entityId: course.id, req });
  return serializeCourse(course);
});

r.post("/:id/archive", { summary: "Archive a course (read-only, records kept)", roles: ["ADMIN"], status: 200 }, async ({ params, user, req }) => {
  const course = await prisma.course.update({
    where: { id: params.id },
    data: { status: "ARCHIVED", archivedAt: new Date() },
    include: { ...teacherInclude, category: true },
  });
  realtime.toCourse(course.id, SOCKET_EVENTS.COURSE_UPDATED, { courseId: course.id, status: course.status });
  await audit({ actorId: user.id, action: "course.archived", entityType: "Course", entityId: course.id, req });
  return serializeCourse(course);
});

r.post("/:id/thumbnail", { summary: "Use an uploaded image (purpose COURSE_THUMBNAIL) as the course thumbnail", roles: ["ADMIN"], body: z.object({ fileId: z.uuid() }), status: 200 }, async ({ params, body, user, req }) => {
  if (!(await prisma.course.findUnique({ where: { id: params.id }, select: { id: true } }))) throw ApiError.notFound("Course");
  const file = await prisma.file.findUnique({ where: { id: body.fileId } });
  if (!file || file.ownerId !== user.id || file.purpose !== "COURSE_THUMBNAIL" || file.deletedAt || file.scanStatus === "INFECTED") {
    throw ApiError.validation({ fields: { fileId: "Upload a thumbnail image first" } });
  }
  const course = await prisma.course.update({
    where: { id: params.id },
    data: { thumbnailUrl: `/api/v1/files/${file.id}/content` },
    include: { ...teacherInclude, category: true },
  });
  realtime.toCourse(course.id, SOCKET_EVENTS.COURSE_UPDATED, { courseId: course.id });
  await audit({ actorId: user.id, action: "course.thumbnail_updated", entityType: "Course", entityId: course.id, metadata: { fileId: file.id }, req });
  return serializeCourse(course);
});

r.delete("/:id/thumbnail", { summary: "Remove the course thumbnail", roles: ["ADMIN"], status: 200 }, async ({ params, user, req }) => {
  if (!(await prisma.course.findUnique({ where: { id: params.id }, select: { id: true } }))) throw ApiError.notFound("Course");
  const course = await prisma.course.update({ where: { id: params.id }, data: { thumbnailUrl: null }, include: { ...teacherInclude, category: true } });
  realtime.toCourse(course.id, SOCKET_EVENTS.COURSE_UPDATED, { courseId: course.id });
  await audit({ actorId: user.id, action: "course.thumbnail_removed", entityType: "Course", entityId: course.id, req });
  return serializeCourse(course);
});

r.post("/:id/teachers", { summary: "Set the teachers assigned to a course", roles: ["ADMIN"], body: courseTeachersSchema, status: 200 }, async ({ params, body, user, req }) => {
  const course = await prisma.course.findUnique({ where: { id: params.id }, include: { teachers: true } });
  if (!course) throw ApiError.notFound("Course");
  const valid = await prisma.user.findMany({ where: { id: { in: body.teacherIds }, role: "TEACHER", deletedAt: null }, select: { id: true } });
  if (valid.length !== new Set(body.teacherIds).size) throw ApiError.validation({ fields: { teacherIds: "Choose valid teacher accounts" } });
  const primary = body.primaryTeacherId && body.teacherIds.includes(body.primaryTeacherId) ? body.primaryTeacherId : body.teacherIds[0];
  const before = new Set(course.teachers.map((t) => t.teacherId));
  await prisma.$transaction([
    prisma.courseTeacher.deleteMany({ where: { courseId: params.id, teacherId: { notIn: body.teacherIds } } }),
    ...body.teacherIds.map((teacherId) =>
      prisma.courseTeacher.upsert({
        where: { courseId_teacherId: { courseId: params.id, teacherId } },
        create: { courseId: params.id, teacherId, isPrimary: teacherId === primary, assignedById: user.id },
        update: { isPrimary: teacherId === primary },
      }),
    ),
  ]);
  const added = body.teacherIds.filter((id) => !before.has(id));
  if (added.length) await notify({ userIds: added, type: "SYSTEM", title: `You have been assigned to ${course.title}`, body: "The course now appears under My Courses.", link: `/courses/${course.id}` });
  realtime.toCourse(course.id, SOCKET_EVENTS.COURSE_UPDATED, { courseId: course.id });
  await audit({ actorId: user.id, action: "course.teachers_assigned", entityType: "Course", entityId: course.id, metadata: { teacherIds: body.teacherIds }, req });
  const updated = await prisma.course.findUniqueOrThrow({ where: { id: params.id }, include: { ...teacherInclude, category: true } });
  return serializeCourse(updated);
});

r.get("/:id/students", { summary: "Students enrolled in a course with their progress", roles: ["ADMIN", "TEACHER"], query: z.object({ status: z.enum(["ACTIVE", "COMPLETED", "DROPPED"]).optional(), search: z.string().trim().max(120).optional() }) }, async ({ params, user, query }) => {
  await assertCourseAccess(user, params.id, "manage");
  const enrollments = await prisma.enrollment.findMany({
    where: {
      courseId: params.id,
      status: query.status ?? { not: "DROPPED" },
      ...(query.search ? { student: { OR: [{ firstName: { contains: query.search, mode: "insensitive" } }, { lastName: { contains: query.search, mode: "insensitive" } }, { email: { contains: query.search, mode: "insensitive" } }] } } : {}),
    },
    orderBy: { student: { firstName: "asc" } },
    include: {
      student: { select: { ...userSummarySelect, studentProfile: { select: { studentNumber: true } }, lastLoginAt: true } },
    },
  });
  const ids = enrollments.map((e) => e.studentId);
  const [progress, grades] = await Promise.all([
    prisma.courseProgress.findMany({ where: { courseId: params.id, studentId: { in: ids } } }),
    prisma.grade.findMany({ where: { submission: { studentId: { in: ids }, assignment: { courseId: params.id } } }, select: { percentage: true, submission: { select: { studentId: true } } } }),
  ]);
  const progressBy = new Map(progress.map((p) => [p.studentId, p]));
  const gradesBy = new Map<string, number[]>();
  for (const g of grades) {
    const list = gradesBy.get(g.submission.studentId) ?? [];
    list.push(g.percentage);
    gradesBy.set(g.submission.studentId, list);
  }
  return Promise.all(
    enrollments.map(async (e) => {
      const att = await attendanceSummary({ studentId: e.studentId, liveClass: { courseId: params.id } });
      const g = gradesBy.get(e.studentId) ?? [];
      const p = progressBy.get(e.studentId);
      return {
        enrollmentId: e.id,
        status: e.status,
        enrolledAt: e.enrolledAt,
        student: { ...userSummary(e.student), studentNumber: e.student.studentProfile?.studentNumber ?? null, lastLoginAt: e.student.lastLoginAt },
        progress: p?.progressPercentage ?? 0,
        completedLessons: p?.completedLessons ?? 0,
        totalLessons: p?.totalLessons ?? 0,
        lastActivityAt: p?.lastActivityAt ?? null,
        attendanceRate: att.rate,
        averageGrade: g.length ? Math.round((g.reduce((s, v) => s + v, 0) / g.length) * 10) / 10 : null,
      };
    }),
  );
});

r.get("/:id/modules", { summary: "Modules and lessons of a course" }, async ({ params, user }) => {
  await assertCourseAccess(user, params.id);
  const student = user.role === "STUDENT";
  return prisma.module.findMany({
    where: { courseId: params.id, ...(student ? { published: true } : {}) },
    orderBy: { position: "asc" },
    include: {
      lessons: {
        where: student ? { published: true } : {},
        orderBy: { position: "asc" },
        select: { id: true, title: true, duration: true, position: true, published: true, isRequired: true },
      },
    },
  });
});

r.post("/:id/modules", { summary: "Add a module to a course", roles: ["ADMIN", "TEACHER"], body: moduleSchema }, async ({ params, body, user }) => {
  await assertCourseAccess(user, params.id, "manage");
  const last = await prisma.module.findFirst({ where: { courseId: params.id }, orderBy: { position: "desc" }, select: { position: true } });
  const created = await prisma.module.create({ data: { courseId: params.id, ...body, position: (last?.position ?? 0) + 1 } });
  realtime.toCourse(params.id, SOCKET_EVENTS.COURSE_UPDATED, { courseId: params.id });
  return created;
});

/** Lesson completion overview for staff. */
r.get("/:id/completion", { summary: "Lesson completion across enrolled students", roles: ["ADMIN", "TEACHER"] }, async ({ params, user }) => {
  await assertCourseAccess(user, params.id, "manage");
  const [lessons, students] = await Promise.all([
    prisma.lesson.findMany({
      where: { ...countedLesson, module: { ...countedLesson.module, courseId: params.id } },
      orderBy: [{ module: { position: "asc" } }, { position: "asc" }],
      select: { id: true, title: true, module: { select: { title: true } }, _count: { select: { progress: { where: { completed: true } } } } },
    }),
    prisma.enrollment.count({ where: { courseId: params.id, status: { not: "DROPPED" } } }),
  ]);
  return {
    students,
    lessons: lessons.map((l) => ({ id: l.id, title: l.title, module: l.module.title, completed: l._count.progress, rate: students ? Math.round((l._count.progress / students) * 100) : 0 })),
  };
});

r.post("/:id/recalculate", { summary: "Recalculate progress for every enrolled student", roles: ["ADMIN"], status: 202 }, async ({ params }) => {
  await recalculateCourseForAll(params.id);
  return { message: "Progress recalculated" };
});

export const coursesRouter = r.router;

// ---------------------------------------------------------------------------
// Course categories
// ---------------------------------------------------------------------------

const c = createRoutes("/course-categories", "Courses");
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 140) || "category";

c.get("/", { summary: "List course categories" }, () =>
  prisma.courseCategory.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { courses: true } } } }),
);

/** Names and slugs are unique; report a clash as a field error rather than a bare conflict. */
async function assertCategoryNameFree(name: string, exceptId?: string) {
  const slug = slugify(name);
  const clash = await prisma.courseCategory.findFirst({
    where: { OR: [{ name: { equals: name, mode: "insensitive" } }, { slug }], ...(exceptId ? { id: { not: exceptId } } : {}) },
    select: { id: true },
  });
  if (clash) throw ApiError.validation({ fields: { name: "A category with this name already exists" } });
  return slug;
}

c.post("/", { summary: "Create a course category", roles: ["ADMIN"], body: categorySchema }, async ({ body, user, req }) => {
  const slug = await assertCategoryNameFree(body.name);
  const category = await prisma.courseCategory.create({ data: { ...body, slug } });
  await audit({ actorId: user.id, action: "category.created", entityType: "CourseCategory", entityId: category.id, metadata: { name: category.name }, req });
  return category;
});

c.patch("/:id", { summary: "Rename a course category", roles: ["ADMIN"], body: categorySchema.partial() }, async ({ params, body, user, req }) => {
  if (!(await prisma.courseCategory.findUnique({ where: { id: params.id }, select: { id: true } }))) throw ApiError.notFound("Category");
  const slug = body.name ? await assertCategoryNameFree(body.name, params.id) : undefined;
  const category = await prisma.courseCategory.update({ where: { id: params.id }, data: { ...body, ...(slug ? { slug } : {}) } });
  await audit({ actorId: user.id, action: "category.updated", entityType: "CourseCategory", entityId: category.id, metadata: { name: category.name }, req });
  return category;
});

c.delete("/:id", { summary: "Delete a course category (courses keep their data)", roles: ["ADMIN"] }, async ({ params, user, req }) => {
  const category = await prisma.courseCategory.findUnique({ where: { id: params.id }, select: { id: true, name: true } });
  if (!category) throw ApiError.notFound("Category");
  await prisma.courseCategory.delete({ where: { id: params.id } });
  await audit({ actorId: user.id, action: "category.deleted", entityType: "CourseCategory", entityId: category.id, metadata: { name: category.name }, req });
  return undefined;
});

export const categoriesRouter = c.router;
