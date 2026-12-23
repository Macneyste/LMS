import {
  DEFAULT_GRADE_SCALE,
  gpaLabel,
  gradeLetter,
  percentage,
  pointsFromPercentage,
  weightedGpa,
  type GradeBand,
} from "@learnova/constants";
import { prisma, type Db } from "../lib/prisma";
import { monthKey } from "../utils/dates";
import { getSystemSettings } from "./settings.service";

/**
 * Grade calculations on the 10-point scale.
 *  - Assignment score = marks ÷ maximum × 100.
 *  - Course grade points = mean published assignment score ÷ 10.
 *  - GPA = credit-weighted mean of course grade points (published grades only).
 */

export function scoreGrade(marks: number, maximumMarks: number, scale: GradeBand[] = DEFAULT_GRADE_SCALE) {
  const pct = percentage(marks, maximumMarks, 2) ?? 0;
  const points = pointsFromPercentage(pct);
  return { percentage: pct, gradePoints: points, gradeLetter: gradeLetter(points, scale) };
}

export async function gradingScale(): Promise<GradeBand[]> {
  return (await getSystemSettings()).grading.scale;
}

export interface CourseGrade {
  courseId: string;
  title: string;
  code: string;
  color: string;
  icon: string;
  credits: number;
  gradedCount: number;
  averagePercentage: number | null;
  gradePoints: number | null;
  gradeLetter: string | null;
}

/** Per-course grades for a student from published grades. */
/** `courseIds` limits the result to those courses (a teacher sees only the courses they teach). */
export async function courseGrades(studentId: string, db: Db = prisma, opts: { publishedOnly?: boolean; courseIds?: string[] } = {}): Promise<CourseGrade[]> {
  const publishedOnly = opts.publishedOnly ?? true;
  const scale = await gradingScale();
  const enrollments = await db.enrollment.findMany({
    where: { studentId, status: { not: "DROPPED" }, ...(opts.courseIds ? { courseId: { in: opts.courseIds } } : {}) },
    select: { course: { select: { id: true, title: true, code: true, color: true, icon: true, credits: true } } },
    orderBy: { enrolledAt: "asc" },
  });
  const grades = await db.grade.findMany({
    where: {
      submission: { studentId },
      ...(publishedOnly ? { publishedAt: { not: null } } : {}),
    },
    select: { percentage: true, submission: { select: { assignment: { select: { courseId: true } } } } },
  });
  const byCourse = new Map<string, number[]>();
  for (const g of grades) {
    const id = g.submission.assignment.courseId;
    if (!byCourse.has(id)) byCourse.set(id, []);
    byCourse.get(id)!.push(g.percentage);
  }
  return enrollments.map(({ course }) => {
    const list = byCourse.get(course.id) ?? [];
    const avg = list.length ? Math.round((list.reduce((s, v) => s + v, 0) / list.length) * 100) / 100 : null;
    const points = avg === null ? null : pointsFromPercentage(avg);
    return {
      courseId: course.id,
      title: course.title,
      code: course.code,
      color: course.color,
      icon: course.icon,
      credits: course.credits,
      gradedCount: list.length,
      averagePercentage: avg,
      gradePoints: points,
      gradeLetter: points === null ? null : gradeLetter(points, scale),
    };
  });
}

export async function gpaFor(studentId: string, db: Db = prisma, courseIds?: string[]) {
  const courses = await courseGrades(studentId, db, { courseIds });
  const graded = courses.filter((c) => c.gradePoints !== null);
  const gpa = weightedGpa(graded.map((c) => ({ points: c.gradePoints!, credits: c.credits })));
  return { gpa, scale: 10, label: gpaLabel(gpa), courses };
}

/** Average published score per month (for the performance chart). */
export async function performanceSeries(studentId: string, months: number, timeZone: string, db: Db = prisma, courseIds?: string[]) {
  const since = new Date();
  since.setUTCMonth(since.getUTCMonth() - months + 1, 1);
  since.setUTCHours(0, 0, 0, 0);
  const grades = await db.grade.findMany({
    where: { submission: { studentId, ...(courseIds ? { assignment: { courseId: { in: courseIds } } } : {}) }, publishedAt: { not: null, gte: since } },
    select: { percentage: true, publishedAt: true },
  });
  const buckets = new Map<string, number[]>();
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date();
    d.setUTCDate(15);
    d.setUTCMonth(d.getUTCMonth() - i);
    buckets.set(monthKey(d, timeZone), []);
  }
  for (const g of grades) {
    const key = monthKey(g.publishedAt!, timeZone);
    buckets.get(key)?.push(g.percentage);
  }
  return [...buckets.entries()].map(([month, list]) => ({
    month,
    label: new Date(`${month}-15T00:00:00Z`).toLocaleString("en-US", { month: "short", timeZone: "UTC" }),
    score: list.length ? Math.round(list.reduce((s, v) => s + v, 0) / list.length) : null,
    count: list.length,
  }));
}

/** Monthly average score across a set of students (staff dashboards). */
export async function cohortPerformance(where: { courseIds?: string[] | null }, months: number, timeZone: string, db: Db = prisma) {
  const since = new Date();
  since.setUTCMonth(since.getUTCMonth() - months + 1, 1);
  since.setUTCHours(0, 0, 0, 0);
  const grades = await db.grade.findMany({
    where: {
      publishedAt: { not: null, gte: since },
      ...(where.courseIds ? { submission: { assignment: { courseId: { in: where.courseIds } } } } : {}),
    },
    select: { percentage: true, publishedAt: true },
  });
  const buckets = new Map<string, number[]>();
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date();
    d.setUTCDate(15);
    d.setUTCMonth(d.getUTCMonth() - i);
    buckets.set(monthKey(d, timeZone), []);
  }
  for (const g of grades) buckets.get(monthKey(g.publishedAt!, timeZone))?.push(g.percentage);
  return [...buckets.entries()].map(([month, list]) => ({
    month,
    label: new Date(`${month}-15T00:00:00Z`).toLocaleString("en-US", { month: "short", timeZone: "UTC" }),
    score: list.length ? Math.round(list.reduce((s, v) => s + v, 0) / list.length) : null,
    count: list.length,
  }));
}
