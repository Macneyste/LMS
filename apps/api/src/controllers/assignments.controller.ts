import { z } from "zod";
import { SOCKET_EVENTS } from "@learnova/constants";
import {
  assignmentListQuery,
  assignmentSchema,
  assignmentUpdateSchema,
  feedbackSchema,
  gradeCreateSchema,
  gradeListQuery,
  gradeSubmissionSchema,
  gradeUpdateSchema,
  reviewQueueQuery,
  submissionListQuery,
  submissionUpdateSchema,
  submitAssignmentSchema,
} from "@learnova/validation";
import type { Prisma } from "../generated/prisma/client";
import { prisma, type Tx } from "../lib/prisma";
import { realtime } from "../lib/realtime";
import { assertCourseAccess, assertStudentAccess, staffCourseScope, teacherCourseIds, visibleCourseIds } from "../services/access.service";
import { audit } from "../services/audit.service";
import { courseGrades, gpaFor } from "../services/grades.service";
import { gradeSubmission, publishGrades, rescoreAssignment } from "../services/grading.service";
import { notify } from "../services/notification.service";
import { recordActivity } from "../services/progress.service";
import { teacherLabel, userSummary, userSummarySelect } from "../services/serializers";
import type { AuthUser } from "../types/express";
import { ApiError } from "../utils/http";
import { createRoutes, page } from "../utils/router";

const fileSelect = { id: true, originalName: true, mimeType: true, size: true } as const;
const courseSelect = { id: true, title: true, code: true, color: true, icon: true } as const;

async function courseStudents(courseId: string) {
  return (await prisma.enrollment.findMany({ where: { courseId, status: "ACTIVE" }, select: { studentId: true } })).map((e) => e.studentId);
}

async function courseTeachers(courseId: string) {
  return (await prisma.courseTeacher.findMany({ where: { courseId }, select: { teacherId: true } })).map((t) => t.teacherId);
}

/** Only files the actor uploaded (or admins) can be attached. */
async function checkFiles(tx: Tx, fileIds: string[], actor: AuthUser, field: string) {
  if (!fileIds.length) return;
  const files = await tx.file.findMany({ where: { id: { in: fileIds }, deletedAt: null, scanStatus: { not: "INFECTED" }, ...(actor.role === "ADMIN" ? {} : { ownerId: actor.id }) }, select: { id: true } });
  if (files.length !== new Set(fileIds).size) throw ApiError.validation({ fields: { [field]: "One or more files could not be attached" } });
}

async function loadAssignment(id: string) {
  const a = await prisma.assignment.findUnique({ where: { id }, include: { course: { select: courseSelect } } });
  if (!a) throw ApiError.notFound("Assignment");
  return a;
}

function hideUnpublishedGrade<T extends { grade: { publishedAt: Date | null } | null }>(s: T, student: boolean): T {
  if (student && s.grade && !s.grade.publishedAt) return { ...s, grade: null };
  return s;
}

const isOverdue = (dueDate: Date) => dueDate.getTime() < Date.now();

// ---------------------------------------------------------------------------
// Assignments
// ---------------------------------------------------------------------------

const a = createRoutes("/assignments", "Assignments");

a.get("/", { summary: "List assignments (students get pending / submitted / graded tabs)", query: assignmentListQuery }, async ({ query, user }) => {
  const ids = await visibleCourseIds(user);
  const student = user.role === "STUDENT";
  const tabFilter: Prisma.AssignmentWhereInput =
    !student || !query.tab
      ? {}
      : query.tab === "pending"
        ? { status: "PUBLISHED", submissions: { none: { studentId: user.id, status: { in: ["SUBMITTED", "GRADED"] } } } }
        : query.tab === "submitted"
          ? { submissions: { some: { studentId: user.id, OR: [{ status: "SUBMITTED" }, { status: "GRADED", grade: { publishedAt: null } }] } } }
          : { submissions: { some: { studentId: user.id, status: "GRADED", grade: { publishedAt: { not: null } } } } };
  const where: Prisma.AssignmentWhereInput = {
    AND: [
      ids ? { courseId: { in: ids } } : {},
      student ? { status: { in: ["PUBLISHED", "CLOSED"] } } : {},
      query.courseId ? { courseId: query.courseId } : {},
      query.status ? { status: query.status } : {},
      query.priority ? { priority: query.priority } : {},
      query.search ? { OR: [{ title: { contains: query.search, mode: "insensitive" } }, { course: { title: { contains: query.search, mode: "insensitive" } } }] } : {},
      tabFilter,
    ],
  };
  const orderBy: Prisma.AssignmentOrderByWithRelationInput[] =
    query.sort === "priority" ? [{ priority: "desc" }, { dueDate: "asc" }] : query.sort === "createdAt" ? [{ createdAt: query.order }] : [{ dueDate: query.tab === "graded" ? "desc" : "asc" }];
  const [rows, total] = await Promise.all([
    prisma.assignment.findMany({
      where,
      orderBy,
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: {
        course: { select: courseSelect },
        teacher: { select: userSummarySelect },
        _count: { select: { attachments: true } },
        ...(student
          ? { submissions: { where: { studentId: user.id }, include: { grade: { select: { marks: true, percentage: true, gradeLetter: true, gradePoints: true, feedback: true, publishedAt: true } } } } }
          : { submissions: { where: { status: { in: ["SUBMITTED", "GRADED", "RETURNED"] } }, select: { status: true } } }),
      },
    }),
    prisma.assignment.count({ where }),
  ]);
  const enrolledBy = new Map<string, number>();
  if (!student && rows.length) {
    const counts = await prisma.enrollment.groupBy({ by: ["courseId"], where: { courseId: { in: [...new Set(rows.map((r) => r.courseId))] }, status: "ACTIVE" }, _count: { _all: true } });
    for (const c of counts) enrolledBy.set(c.courseId, c._count._all);
  }
  const data = rows.map((row) => {
    const { submissions, teacher, ...rest } = row as typeof row & { submissions: { status: string; grade?: { publishedAt: Date | null } | null }[] };
    const base = { ...rest, teacher: userSummary(teacher), teacherName: teacherLabel(teacher), overdue: isOverdue(row.dueDate) };
    if (student) {
      const mine = submissions[0] ? hideUnpublishedGrade(submissions[0] as { grade: { publishedAt: Date | null } | null }, true) : null;
      return { ...base, submission: mine };
    }
    return {
      ...base,
      stats: {
        students: enrolledBy.get(row.courseId) ?? 0,
        submitted: submissions.length,
        graded: submissions.filter((s) => s.status === "GRADED").length,
      },
    };
  });
  return page(data, total, query);
});

a.post("/", { summary: "Create an assignment", roles: ["ADMIN", "TEACHER"], body: assignmentSchema }, async ({ body, user, req }) => {
  await assertCourseAccess(user, body.courseId, "manage");
  const { attachmentFileIds, publish, ...data } = body;
  let teacherId = user.id;
  if (user.role === "ADMIN") {
    const primary = await prisma.courseTeacher.findFirst({ where: { courseId: body.courseId }, orderBy: [{ isPrimary: "desc" }, { assignedAt: "asc" }] });
    if (!primary) throw ApiError.badRequest("Assign a teacher to this course first");
    teacherId = primary.teacherId;
  }
  const created = await prisma.$transaction(async (tx) => {
    await checkFiles(tx, attachmentFileIds, user, "attachmentFileIds");
    return tx.assignment.create({
      data: {
        ...data,
        teacherId,
        dueDate: new Date(data.dueDate),
        status: publish ? "PUBLISHED" : "DRAFT",
        publishedAt: publish ? new Date() : null,
        attachments: { create: attachmentFileIds.map((fileId) => ({ fileId })) },
      },
      include: { course: { select: courseSelect } },
    });
  });
  if (publish) await announceAssignment(created);
  await audit({ actorId: user.id, action: "assignment.created", entityType: "Assignment", entityId: created.id, req });
  return created;
});

async function announceAssignment(asg: { id: string; title: string; courseId: string; dueDate: Date; course: { title: string } }) {
  const students = await courseStudents(asg.courseId);
  realtime.toCourse(asg.courseId, SOCKET_EVENTS.ASSIGNMENT_CREATED, { assignmentId: asg.id, courseId: asg.courseId });
  await notify({ userIds: students, type: "ASSIGNMENT", title: `New assignment: ${asg.title}`, body: `${asg.course.title} · due ${asg.dueDate.toISOString()}`, link: `/assignments/${asg.id}`, data: { assignmentId: asg.id, dueDate: asg.dueDate.toISOString() } });
}

a.get("/:id", { summary: "Assignment details with the student's submission or staff statistics" }, async ({ params, user }) => {
  const asg = await loadAssignment(params.id);
  await assertCourseAccess(user, asg.courseId);
  const student = user.role === "STUDENT";
  if (student && asg.status === "DRAFT") throw ApiError.notFound("Assignment");
  const [attachments, teacher] = await Promise.all([
    prisma.assignmentAttachment.findMany({ where: { assignmentId: asg.id }, include: { file: { select: fileSelect } } }),
    prisma.user.findUniqueOrThrow({ where: { id: asg.teacherId }, select: userSummarySelect }),
  ]);
  const base = {
    ...asg,
    teacher: userSummary(teacher),
    teacherName: teacherLabel(teacher),
    overdue: isOverdue(asg.dueDate),
    attachments: attachments.map((x) => ({ ...x.file, url: `/files/${x.file.id}/content` })),
  };
  if (student) {
    const submission = await prisma.submission.findUnique({
      where: { assignmentId_studentId: { assignmentId: asg.id, studentId: user.id } },
      include: { grade: true, attachments: { include: { file: { select: fileSelect } } } },
    });
    const canSubmit = asg.status === "PUBLISHED" && (!isOverdue(asg.dueDate) || asg.allowLateSubmission) && (!submission || submission.status === "DRAFT" || submission.status === "RETURNED");
    return { ...base, canSubmit, submission: submission ? hideUnpublishedGrade(submission, true) : null };
  }
  const [students, byStatus] = await Promise.all([
    prisma.enrollment.count({ where: { courseId: asg.courseId, status: "ACTIVE" } }),
    prisma.submission.groupBy({ by: ["status"], where: { assignmentId: asg.id }, _count: { _all: true } }),
  ]);
  const count = (s: string) => byStatus.find((b) => b.status === s)?._count._all ?? 0;
  return { ...base, stats: { students, submitted: count("SUBMITTED") + count("GRADED"), graded: count("GRADED"), returned: count("RETURNED"), drafts: count("DRAFT") } };
});

a.patch("/:id", { summary: "Update, publish or close an assignment", roles: ["ADMIN", "TEACHER"], body: assignmentUpdateSchema }, async ({ params, body, user, req }) => {
  const asg = await loadAssignment(params.id);
  await assertCourseAccess(user, asg.courseId, "manage");
  const { attachmentFileIds, ...data } = body;
  if (data.maximumMarks !== undefined && data.maximumMarks !== asg.maximumMarks) await rescoreAssignment(asg.id, data.maximumMarks, user.id);
  const publishingNow = data.status === "PUBLISHED" && asg.status === "DRAFT";
  const updated = await prisma.$transaction(async (tx) => {
    if (attachmentFileIds) {
      await checkFiles(tx, attachmentFileIds, user, "attachmentFileIds");
      await tx.assignmentAttachment.deleteMany({ where: { assignmentId: asg.id, fileId: { notIn: attachmentFileIds } } });
      await tx.assignmentAttachment.createMany({ data: attachmentFileIds.map((fileId) => ({ assignmentId: asg.id, fileId })), skipDuplicates: true });
    }
    return tx.assignment.update({
      where: { id: asg.id },
      data: {
        ...data,
        dueDate: data.dueDate ? new Date(data.dueDate) : undefined,
        ...(data.dueDate ? { reminderSentAt: null } : {}),
        ...(publishingNow ? { publishedAt: asg.publishedAt ?? new Date() } : {}),
      },
      include: { course: { select: courseSelect } },
    });
  });
  if (publishingNow) await announceAssignment(updated);
  else if (updated.status === "PUBLISHED" && data.dueDate && new Date(data.dueDate).getTime() !== asg.dueDate.getTime()) {
    await notify({ userIds: await courseStudents(asg.courseId), type: "DEADLINE", title: `Due date changed: ${asg.title}`, body: `${asg.course.title} · now due ${updated.dueDate.toISOString()}`, link: `/assignments/${asg.id}` });
  }
  realtime.toCourse(asg.courseId, SOCKET_EVENTS.COURSE_UPDATED, { courseId: asg.courseId, assignmentId: asg.id });
  await audit({ actorId: user.id, action: "assignment.updated", entityType: "Assignment", entityId: asg.id, metadata: { fields: Object.keys(body) }, req });
  return updated;
});

a.delete("/:id", { summary: "Delete an assignment with no submissions", roles: ["ADMIN", "TEACHER"] }, async ({ params, user, req }) => {
  const asg = await loadAssignment(params.id);
  await assertCourseAccess(user, asg.courseId, "manage");
  const submitted = await prisma.submission.count({ where: { assignmentId: asg.id, status: { not: "DRAFT" } } });
  if (submitted) throw ApiError.conflict("Students have submitted this assignment. Close it instead so their work is kept.");
  await prisma.assignment.delete({ where: { id: asg.id } });
  await audit({ actorId: user.id, action: "assignment.deleted", entityType: "Assignment", entityId: asg.id, metadata: { title: asg.title }, req });
  return undefined;
});

a.post("/:id/submit", { summary: "Submit (or save a draft of) an assignment", roles: ["STUDENT"], body: submitAssignmentSchema, status: 200 }, async ({ params, body, user }) => {
  const asg = await loadAssignment(params.id);
  const enrolled = await prisma.enrollment.findUnique({ where: { studentId_courseId: { studentId: user.id, courseId: asg.courseId } } });
  if (!enrolled || enrolled.status !== "ACTIVE") throw ApiError.forbidden("You are not enrolled in this course");
  if (asg.status !== "PUBLISHED") throw ApiError.conflict(asg.status === "CLOSED" ? "This assignment is closed" : "This assignment is not open yet");
  const late = isOverdue(asg.dueDate);
  if (body.submit && late && !asg.allowLateSubmission) throw ApiError.conflict("The due date has passed and late submissions are not accepted");

  const existing = await prisma.submission.findUnique({ where: { assignmentId_studentId: { assignmentId: asg.id, studentId: user.id } } });
  if (existing && (existing.status === "SUBMITTED" || existing.status === "GRADED")) throw ApiError.conflict("You have already submitted this assignment");
  if (body.submit && !body.answerText && body.attachmentFileIds.length === 0) throw ApiError.validation({ fields: { answerText: "Write an answer or attach a file before submitting" } });

  const resubmission = existing?.status === "RETURNED";
  const now = new Date();
  const submission = await prisma.$transaction(async (tx) => {
    await checkFiles(tx, body.attachmentFileIds, user, "attachmentFileIds");
    const data = {
      answerText: body.answerText,
      progressPercentage: body.submit ? 100 : (body.progressPercentage ?? existing?.progressPercentage ?? 0),
      status: body.submit ? ("SUBMITTED" as const) : resubmission ? ("RETURNED" as const) : ("DRAFT" as const),
      submittedAt: body.submit ? now : null,
      isLate: body.submit ? late : false,
    };
    const row = existing
      ? await tx.submission.update({ where: { id: existing.id }, data: { ...data, attemptNumber: resubmission && body.submit ? existing.attemptNumber + 1 : existing.attemptNumber } })
      : await tx.submission.create({ data: { ...data, assignmentId: asg.id, studentId: user.id } });
    await tx.submissionAttachment.deleteMany({ where: { submissionId: row.id, fileId: { notIn: body.attachmentFileIds } } });
    if (body.attachmentFileIds.length) await tx.submissionAttachment.createMany({ data: body.attachmentFileIds.map((fileId) => ({ submissionId: row.id, fileId })), skipDuplicates: true });
    return row;
  });

  if (body.submit) {
    await recordActivity(user.id, "ASSIGNMENT_SUBMITTED", { courseId: asg.courseId, referenceId: asg.id, metadata: { late } });
    const teachers = await courseTeachers(asg.courseId);
    const payload = { assignmentId: asg.id, submissionId: submission.id, studentId: user.id, courseId: asg.courseId };
    realtime.toUser(user.id, SOCKET_EVENTS.ASSIGNMENT_SUBMITTED, payload);
    realtime.toUsers(teachers, SOCKET_EVENTS.ASSIGNMENT_SUBMITTED, payload);
    await notify({ userIds: teachers, type: "SUBMISSION", title: `${user.firstName} ${user.lastName} submitted ${asg.title}`, body: `${asg.course.title}${late ? " · late" : ""}`, link: `/assignments/${asg.id}/submissions`, data: payload });
    const { evaluateAchievements } = await import("../services/achievements.service");
    await evaluateAchievements(user.id);
  }
  return prisma.submission.findUniqueOrThrow({ where: { id: submission.id }, include: { attachments: { include: { file: { select: fileSelect } } } } });
});

a.get("/:id/submissions", { summary: "Every enrolled student's submission state", roles: ["ADMIN", "TEACHER"], query: submissionListQuery }, async ({ params, query, user }) => {
  const asg = await loadAssignment(params.id);
  await assertCourseAccess(user, asg.courseId, "manage");
  const enrollments = await prisma.enrollment.findMany({
    where: { courseId: asg.courseId, status: { not: "DROPPED" }, ...(query.search ? { student: { OR: [{ firstName: { contains: query.search, mode: "insensitive" } }, { lastName: { contains: query.search, mode: "insensitive" } }] } } : {}) },
    orderBy: { student: { firstName: "asc" } },
    select: { student: { select: { ...userSummarySelect, studentProfile: { select: { studentNumber: true } } } } },
  });
  const subs = await prisma.submission.findMany({
    where: { assignmentId: asg.id },
    include: { grade: true, _count: { select: { attachments: true } } },
  });
  const byStudent = new Map(subs.map((s) => [s.studentId, s]));
  const rows = enrollments
    .map(({ student }) => {
      const s = byStudent.get(student.id);
      return {
        student: { ...userSummary(student), studentNumber: student.studentProfile?.studentNumber ?? null },
        submission: s ? { id: s.id, status: s.status, submittedAt: s.submittedAt, isLate: s.isLate, attemptNumber: s.attemptNumber, attachments: s._count.attachments } : null,
        grade: s?.grade ? { id: s.grade.id, marks: s.grade.marks, percentage: s.grade.percentage, gradeLetter: s.grade.gradeLetter, publishedAt: s.grade.publishedAt } : null,
        state: !s || s.status === "DRAFT" ? (isOverdue(asg.dueDate) ? "MISSING" : "NOT_SUBMITTED") : s.status,
      };
    })
    .filter((r) => !query.status || r.submission?.status === query.status);
  const start = (query.page - 1) * query.pageSize;
  return page(rows.slice(start, start + query.pageSize), rows.length, query);
});

a.post("/:id/publish-grades", { summary: "Publish every unpublished grade of an assignment", roles: ["ADMIN", "TEACHER"], status: 200 }, async ({ params, user }) => {
  const asg = await loadAssignment(params.id);
  await assertCourseAccess(user, asg.courseId, "manage");
  const ids = (await prisma.grade.findMany({ where: { submission: { assignmentId: asg.id }, publishedAt: null }, select: { id: true } })).map((g) => g.id);
  return { published: ids.length ? await publishGrades(user, ids) : 0 };
});

export const assignmentsRouter = a.router;

// ---------------------------------------------------------------------------
// Submissions
// ---------------------------------------------------------------------------

const s = createRoutes("/submissions", "Assignments");

async function loadSubmissionFor(user: AuthUser, id: string, mode: "view" | "manage") {
  const sub = await prisma.submission.findUnique({
    where: { id },
    include: {
      grade: { include: { history: { orderBy: { createdAt: "desc" }, take: 20 } } },
      attachments: { include: { file: { select: fileSelect } } },
      assignment: { include: { course: { select: courseSelect } } },
      student: { select: userSummarySelect },
    },
  });
  if (!sub) throw ApiError.notFound("Submission");
  if (user.role === "STUDENT") {
    if (sub.studentId !== user.id || mode === "manage") throw ApiError.notFound("Submission");
  } else {
    await assertCourseAccess(user, sub.assignment.courseId, "manage");
  }
  return sub;
}

s.get(
  "/",
  { summary: "Submissions awaiting review in the courses the user manages", roles: ["ADMIN", "TEACHER"], query: reviewQueueQuery },
  async ({ query, user }) => {
    const ids = await visibleCourseIds(user);
    const where: Prisma.SubmissionWhereInput = {
      status: query.status ?? "SUBMITTED",
      assignment: { AND: [ids ? { courseId: { in: ids } } : {}, query.courseId ? { courseId: query.courseId } : {}] },
    };
    const [rows, total] = await Promise.all([
      prisma.submission.findMany({
        where,
        orderBy: { submittedAt: "asc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        include: { student: { select: userSummarySelect }, assignment: { select: { id: true, title: true, maximumMarks: true, dueDate: true, course: { select: courseSelect } } } },
      }),
      prisma.submission.count({ where }),
    ]);
    const data = rows.map((r) => ({
      id: r.id,
      status: r.status,
      submittedAt: r.submittedAt,
      isLate: r.isLate,
      attemptNumber: r.attemptNumber,
      student: userSummary(r.student),
      assignment: { id: r.assignment.id, title: r.assignment.title, maximumMarks: r.assignment.maximumMarks, dueDate: r.assignment.dueDate },
      course: r.assignment.course,
    }));
    return page(data, total, query);
  },
);

s.get("/:id", { summary: "A submission with attachments and grade" }, async ({ params, user }) => {
  const sub = await loadSubmissionFor(user, params.id, "view");
  const student = user.role === "STUDENT";
  const visible = hideUnpublishedGrade(sub, student);
  return {
    ...visible,
    student: userSummary(sub.student),
    grade: visible.grade ? { ...visible.grade, history: student ? undefined : visible.grade.history } : null,
    attachments: sub.attachments.map((x) => ({ ...x.file, url: `/files/${x.file.id}/content` })),
  };
});

s.patch("/:id", { summary: "Edit a draft or returned submission", roles: ["STUDENT"], body: submissionUpdateSchema }, async ({ params, body, user }) => {
  const sub = await loadSubmissionFor(user, params.id, "view");
  if (sub.status !== "DRAFT" && sub.status !== "RETURNED") throw ApiError.conflict("Submitted work can no longer be edited");
  await prisma.$transaction(async (tx) => {
    if (body.attachmentFileIds) {
      await checkFiles(tx, body.attachmentFileIds, user, "attachmentFileIds");
      await tx.submissionAttachment.deleteMany({ where: { submissionId: sub.id, fileId: { notIn: body.attachmentFileIds } } });
      await tx.submissionAttachment.createMany({ data: body.attachmentFileIds.map((fileId) => ({ submissionId: sub.id, fileId })), skipDuplicates: true });
    }
    await tx.submission.update({ where: { id: sub.id }, data: { answerText: body.answerText, progressPercentage: body.progressPercentage } });
  });
  return prisma.submission.findUniqueOrThrow({ where: { id: sub.id }, include: { attachments: { include: { file: { select: fileSelect } } } } });
});

s.post("/:id/grade", { summary: "Grade a submission", roles: ["ADMIN", "TEACHER"], body: gradeSubmissionSchema, status: 200 }, async ({ params, body, user }) => gradeSubmission(user, params.id, body));

s.post("/:id/feedback", { summary: "Send feedback, optionally returning the work for revision", roles: ["ADMIN", "TEACHER"], body: feedbackSchema, status: 200 }, async ({ params, body, user }) => {
  const sub = await loadSubmissionFor(user, params.id, "manage");
  if (sub.status === "DRAFT") throw ApiError.conflict("The student has not submitted this assignment yet");
  if (body.returnForRevision) {
    if (sub.grade?.publishedAt) throw ApiError.conflict("This grade is already published. Update the grade instead of returning the work.");
    await prisma.submission.update({ where: { id: sub.id }, data: { status: "RETURNED", returnedAt: new Date(), returnNote: body.feedback } });
  } else if (sub.grade) {
    await prisma.grade.update({ where: { id: sub.grade.id }, data: { feedback: body.feedback } });
    await prisma.gradeHistory.create({ data: { gradeId: sub.grade.id, changedById: user.id, previousMarks: sub.grade.marks, newMarks: sub.grade.marks, previousLetter: sub.grade.gradeLetter, newLetter: sub.grade.gradeLetter, previousFeedback: sub.grade.feedback, newFeedback: body.feedback, action: "FEEDBACK" } });
  } else {
    await prisma.submission.update({ where: { id: sub.id }, data: { returnNote: body.feedback } });
  }
  await notify({
    userIds: [sub.studentId],
    type: "FEEDBACK",
    title: body.returnForRevision ? `Revision requested: ${sub.assignment.title}` : `New feedback on ${sub.assignment.title}`,
    body: body.feedback.slice(0, 180),
    link: `/assignments/${sub.assignmentId}`,
  });
  realtime.toUser(sub.studentId, SOCKET_EVENTS.ASSIGNMENT_GRADED, { assignmentId: sub.assignmentId, submissionId: sub.id, feedback: true });
  return prisma.submission.findUniqueOrThrow({ where: { id: sub.id }, include: { grade: true } });
});

export const submissionsRouter = s.router;

// ---------------------------------------------------------------------------
// Grades
// ---------------------------------------------------------------------------

const g = createRoutes("/grades", "Grades");

g.get("/", { summary: "List grades (students see only their published grades)", query: gradeListQuery }, async ({ query, user }) => {
  const student = user.role === "STUDENT";
  if (query.studentId && !student) await assertStudentAccess(user, query.studentId);
  const scope: Prisma.GradeWhereInput = student
    ? { submission: { studentId: user.id }, publishedAt: { not: null } }
    : user.role === "TEACHER"
      ? { submission: { assignment: { courseId: { in: await teacherCourseIds(user.id) } } } }
      : {};
  const where: Prisma.GradeWhereInput = {
    AND: [
      scope,
      query.courseId ? { submission: { assignment: { courseId: query.courseId } } } : {},
      query.assignmentId ? { submission: { assignmentId: query.assignmentId } } : {},
      query.studentId && !student ? { submission: { studentId: query.studentId } } : {},
      query.published && !student ? { publishedAt: query.published === "true" ? { not: null } : null } : {},
      query.search
        ? { OR: [{ submission: { assignment: { title: { contains: query.search, mode: "insensitive" } } } }, { submission: { student: { firstName: { contains: query.search, mode: "insensitive" } } } }, { submission: { student: { lastName: { contains: query.search, mode: "insensitive" } } } }] }
        : {},
    ],
  };
  const [rows, total] = await Promise.all([
    prisma.grade.findMany({
      where,
      orderBy: query.sort === "marks" ? { percentage: query.order } : { gradedAt: query.order },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: {
        submission: {
          select: {
            id: true,
            submittedAt: true,
            isLate: true,
            student: { select: userSummarySelect },
            assignment: { select: { id: true, title: true, maximumMarks: true, dueDate: true, course: { select: courseSelect } } },
          },
        },
      },
    }),
    prisma.grade.count({ where }),
  ]);
  return page(
    rows.map(({ submission, ...grade }) => ({
      ...grade,
      submissionId: submission.id,
      submittedAt: submission.submittedAt,
      isLate: submission.isLate,
      student: userSummary(submission.student),
      assignment: { id: submission.assignment.id, title: submission.assignment.title, maximumMarks: submission.assignment.maximumMarks, dueDate: submission.assignment.dueDate },
      course: submission.assignment.course,
    })),
    total,
    query,
  );
});

g.post("/", { summary: "Grade a submission", roles: ["ADMIN", "TEACHER"], body: gradeCreateSchema }, async ({ body, user }) => {
  const { submissionId, ...input } = body;
  const exists = await prisma.grade.findUnique({ where: { submissionId } });
  if (exists) throw ApiError.conflict("This submission is already graded. Update the existing grade.");
  return gradeSubmission(user, submissionId, input);
});

g.get("/gpa", { summary: "GPA and per-course grades", query: z.object({ studentId: z.uuid().optional() }) }, async ({ query, user }) => {
  const studentId = user.role === "STUDENT" ? user.id : query.studentId;
  if (!studentId) throw ApiError.validation({ fields: { studentId: "Choose a student" } });
  if (user.role !== "STUDENT") await assertStudentAccess(user, studentId);
  return gpaFor(studentId, prisma, await staffCourseScope(user));
});

g.get("/courses", { summary: "Per-course grade summary", query: z.object({ studentId: z.uuid().optional() }) }, async ({ query, user }) => {
  const studentId = user.role === "STUDENT" ? user.id : query.studentId;
  if (!studentId) throw ApiError.validation({ fields: { studentId: "Choose a student" } });
  if (user.role !== "STUDENT") await assertStudentAccess(user, studentId);
  return courseGrades(studentId, prisma, { courseIds: await staffCourseScope(user) });
});

g.patch("/:id", { summary: "Change marks or feedback (kept in grade history)", roles: ["ADMIN", "TEACHER"], body: gradeUpdateSchema }, async ({ params, body, user }) => {
  const grade = await prisma.grade.findUnique({ where: { id: params.id } });
  if (!grade) throw ApiError.notFound("Grade");
  return gradeSubmission(user, grade.submissionId, { marks: body.marks ?? grade.marks, feedback: body.feedback, reason: body.reason });
});

g.get("/:id/history", { summary: "Change history of a grade", roles: ["ADMIN", "TEACHER"] }, async ({ params, user }) => {
  const grade = await prisma.grade.findUnique({ where: { id: params.id }, select: { submission: { select: { assignment: { select: { courseId: true } } } } } });
  if (!grade) throw ApiError.notFound("Grade");
  await assertCourseAccess(user, grade.submission.assignment.courseId, "manage");
  const rows = await prisma.gradeHistory.findMany({ where: { gradeId: params.id }, orderBy: { createdAt: "desc" }, include: { changedBy: { select: { id: true, firstName: true, lastName: true } } } });
  return rows;
});

g.post("/:id/publish", { summary: "Publish a grade to the student", roles: ["ADMIN", "TEACHER"], status: 200 }, async ({ params, user }) => ({ published: await publishGrades(user, [params.id]) }));

g.post("/publish", { summary: "Publish several grades", roles: ["ADMIN", "TEACHER"], body: z.object({ gradeIds: z.array(z.uuid()).min(1).max(500) }), status: 200 }, async ({ body, user }) => ({
  published: await publishGrades(user, body.gradeIds),
}));

export const gradesRouter = g.router;
