import { SOCKET_EVENTS } from "@learnova/constants";
import { prisma } from "../lib/prisma";
import { realtime } from "../lib/realtime";
import type { AuthUser } from "../types/express";
import { ApiError } from "../utils/http";
import { assertCourseAccess } from "./access.service";
import { audit } from "./audit.service";
import { gradingScale, scoreGrade } from "./grades.service";
import { notify } from "./notification.service";

/**
 * Grading workflow shared by /submissions/:id/grade and /grades:
 * marks are validated against the assignment maximum, the letter and points
 * come from the configured scale, every change is written to GradeHistory,
 * and students see a grade only after it is published.
 */

async function loadSubmission(id: string) {
  const s = await prisma.submission.findUnique({
    where: { id },
    include: {
      grade: true,
      assignment: { select: { id: true, title: true, courseId: true, maximumMarks: true, course: { select: { title: true } } } },
    },
  });
  if (!s) throw ApiError.notFound("Submission");
  return s;
}

async function announceGrade(studentId: string, assignment: { id: string; title: string; courseId: string; course: { title: string } }, gradeId: string, updated: boolean) {
  const payload = { assignmentId: assignment.id, courseId: assignment.courseId, gradeId };
  realtime.toUser(studentId, SOCKET_EVENTS.ASSIGNMENT_GRADED, payload);
  realtime.toUser(studentId, SOCKET_EVENTS.PROGRESS_UPDATED, { courseId: assignment.courseId });
  await notify({
    userIds: [studentId],
    type: "GRADE",
    title: updated ? `Grade updated: ${assignment.title}` : `Grade published: ${assignment.title}`,
    body: assignment.course.title,
    link: `/grades`,
    data: payload,
  });
  const { evaluateAchievements } = await import("./achievements.service");
  await evaluateAchievements(studentId);
}

export async function gradeSubmission(actor: AuthUser, submissionId: string, input: { marks: number; feedback?: string | null; publish?: boolean; reason?: string | null }) {
  const s = await loadSubmission(submissionId);
  await assertCourseAccess(actor, s.assignment.courseId, "manage");
  if (s.status === "DRAFT") throw ApiError.conflict("The student has not submitted this assignment yet");
  if (input.marks > s.assignment.maximumMarks) throw ApiError.validation({ fields: { marks: `Marks cannot exceed ${s.assignment.maximumMarks}` } });

  const score = scoreGrade(input.marks, s.assignment.maximumMarks, await gradingScale());
  const feedback = input.feedback === undefined ? (s.grade?.feedback ?? null) : input.feedback;
  const publish = input.publish ?? Boolean(s.grade?.publishedAt);
  const wasPublished = Boolean(s.grade?.publishedAt);

  const grade = await prisma.$transaction(async (tx) => {
    const g = await tx.grade.upsert({
      where: { submissionId },
      create: { submissionId, teacherId: actor.id, marks: input.marks, feedback, ...score, publishedAt: publish ? new Date() : null },
      update: { teacherId: actor.id, marks: input.marks, feedback, ...score, gradedAt: new Date(), publishedAt: publish ? (s.grade?.publishedAt ?? new Date()) : null },
    });
    await tx.gradeHistory.create({
      data: {
        gradeId: g.id,
        changedById: actor.id,
        previousMarks: s.grade?.marks ?? null,
        newMarks: input.marks,
        previousLetter: s.grade?.gradeLetter ?? null,
        newLetter: score.gradeLetter,
        previousFeedback: s.grade?.feedback ?? null,
        newFeedback: feedback,
        action: s.grade ? "UPDATED" : "CREATED",
        reason: input.reason ?? null,
      },
    });
    await tx.submission.update({ where: { id: submissionId }, data: { status: "GRADED" } });
    return g;
  });

  realtime.toUser(actor.id, SOCKET_EVENTS.ASSIGNMENT_GRADED, { assignmentId: s.assignmentId, submissionId, gradeId: grade.id });
  if (publish) await announceGrade(s.studentId, s.assignment, grade.id, wasPublished);
  await audit({ actorId: actor.id, action: s.grade ? "grade.updated" : "grade.created", entityType: "Grade", entityId: grade.id, metadata: { marks: input.marks, published: publish } });
  return grade;
}

export async function publishGrades(actor: AuthUser, gradeIds: string[]) {
  const grades = await prisma.grade.findMany({
    where: { id: { in: gradeIds } },
    include: { submission: { select: { studentId: true, assignment: { select: { id: true, title: true, courseId: true, course: { select: { title: true } } } } } } },
  });
  if (grades.length !== new Set(gradeIds).size) throw ApiError.notFound("Grade");
  for (const courseId of new Set(grades.map((g) => g.submission.assignment.courseId))) await assertCourseAccess(actor, courseId, "manage");
  const pending = grades.filter((g) => !g.publishedAt);
  if (!pending.length) return 0;
  const now = new Date();
  await prisma.$transaction([
    prisma.grade.updateMany({ where: { id: { in: pending.map((g) => g.id) } }, data: { publishedAt: now } }),
    prisma.gradeHistory.createMany({
      data: pending.map((g) => ({ gradeId: g.id, changedById: actor.id, previousMarks: g.marks, newMarks: g.marks, previousLetter: g.gradeLetter, newLetter: g.gradeLetter, action: "PUBLISHED" })),
    }),
  ]);
  for (const g of pending) await announceGrade(g.submission.studentId, g.submission.assignment, g.id, false);
  await audit({ actorId: actor.id, action: "grade.published", entityType: "Grade", metadata: { count: pending.length, gradeIds: pending.map((g) => g.id) } });
  return pending.length;
}

/** Re-score grades after a scale or maximum-marks change. */
export async function rescoreAssignment(assignmentId: string, maximumMarks: number, actorId: string) {
  const scale = await gradingScale();
  const grades = await prisma.grade.findMany({ where: { submission: { assignmentId } } });
  for (const g of grades) {
    if (g.marks > maximumMarks) throw ApiError.conflict(`Some marks are above ${maximumMarks}. Lower those grades first.`);
  }
  for (const g of grades) {
    const score = scoreGrade(g.marks, maximumMarks, scale);
    await prisma.grade.update({ where: { id: g.id }, data: score });
    if (score.gradeLetter !== g.gradeLetter) {
      await prisma.gradeHistory.create({ data: { gradeId: g.id, changedById: actorId, previousMarks: g.marks, newMarks: g.marks, previousLetter: g.gradeLetter, newLetter: score.gradeLetter, action: "RESCORED", reason: "Maximum marks changed" } });
    }
  }
}
