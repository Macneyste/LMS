import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import type { ReportKind, ReportQuery } from "@learnova/validation";
import type { Prisma } from "../generated/prisma/client";
import { prisma } from "../lib/prisma";
import type { AuthUser } from "../types/express";
import { parseBoundary } from "../utils/dates";
import { ApiError } from "../utils/http";
import { assertCourseAccess, assertStudentAccess, teacherCourseIds } from "./access.service";
import { attendanceSummary } from "./attendance.service";
import { gpaFor } from "./grades.service";
import { getSystemSettings } from "./settings.service";
import { fullName, teacherLabel } from "./serializers";

export interface ReportColumn {
  key: string;
  label: string;
  type?: "text" | "number" | "percent" | "date";
}

export interface Report {
  kind: ReportKind;
  title: string;
  generatedAt: Date;
  columns: ReportColumn[];
  rows: Record<string, string | number | Date | null>[];
  summary: Record<string, string | number | null>;
}

const avg = (list: number[]) => (list.length ? Math.round((list.reduce((s, v) => s + v, 0) / list.length) * 10) / 10 : null);

/** Course ids the requester may report on; null = all. */
async function scopeCourses(user: AuthUser, q: ReportQuery): Promise<string[] | null> {
  if (q.courseId) {
    await assertCourseAccess(user, q.courseId, "manage");
    return [q.courseId];
  }
  if (user.role === "ADMIN") return q.teacherId ? teacherCourseIds(q.teacherId) : null;
  return teacherCourseIds(user.id);
}

function range(user: AuthUser, q: ReportQuery) {
  return { from: parseBoundary(q.from, user.timezone), to: parseBoundary(q.to, user.timezone, true) };
}

export async function buildReport(kind: ReportKind, user: AuthUser, q: ReportQuery): Promise<Report> {
  if (user.role === "STUDENT") throw ApiError.forbidden();
  if (kind === "teachers" && user.role !== "ADMIN") throw ApiError.forbidden();
  if (q.studentId) await assertStudentAccess(user, q.studentId);
  const courses = await scopeCourses(user, q);
  const { from, to } = range(user, q);
  const courseFilter = courses ? { in: courses } : undefined;
  const base = { kind, generatedAt: new Date() };

  switch (kind) {
    case "students": {
      const where: Prisma.UserWhereInput = {
        role: "STUDENT",
        deletedAt: null,
        ...(q.studentId ? { id: q.studentId } : {}),
        ...(courseFilter ? { enrollments: { some: { courseId: courseFilter, status: { not: "DROPPED" } } } } : {}),
      };
      const students = await prisma.user.findMany({ where, orderBy: { firstName: "asc" }, select: { id: true, firstName: true, lastName: true, email: true, status: true, studentProfile: { select: { studentNumber: true, program: true } }, _count: { select: { enrollments: { where: { status: "ACTIVE" } } } } } });
      const rows = [];
      for (const s of students) {
        const [gpa, att, progress] = await Promise.all([
          gpaFor(s.id),
          attendanceSummary({ studentId: s.id, ...(courseFilter ? { liveClass: { courseId: courseFilter } } : {}) }),
          prisma.courseProgress.findMany({ where: { studentId: s.id, ...(courseFilter ? { courseId: courseFilter } : {}) }, select: { progressPercentage: true } }),
        ]);
        rows.push({
          studentNumber: s.studentProfile?.studentNumber ?? "",
          name: fullName(s),
          email: s.email,
          program: s.studentProfile?.program ?? "",
          status: s.status,
          courses: s._count.enrollments,
          progress: avg(progress.map((p) => p.progressPercentage)) ?? 0,
          attendance: att.rate,
          gpa: gpa.gpa,
        });
      }
      return {
        ...base,
        title: "Student report",
        columns: [
          { key: "studentNumber", label: "Student ID" },
          { key: "name", label: "Name" },
          { key: "email", label: "Email" },
          { key: "program", label: "Program" },
          { key: "status", label: "Status" },
          { key: "courses", label: "Active courses", type: "number" },
          { key: "progress", label: "Progress", type: "percent" },
          { key: "attendance", label: "Attendance", type: "percent" },
          { key: "gpa", label: "GPA", type: "number" },
        ],
        rows,
        summary: { students: rows.length, averageGpa: avg(rows.map((r) => r.gpa).filter((v): v is number => typeof v === "number" && v > 0)), averageAttendance: avg(rows.map((r) => r.attendance).filter((v): v is number => typeof v === "number")) },
      };
    }

    case "teachers": {
      const teachers = await prisma.user.findMany({
        where: { role: "TEACHER", deletedAt: null, ...(q.teacherId ? { id: q.teacherId } : {}) },
        orderBy: { firstName: "asc" },
        select: { id: true, firstName: true, lastName: true, email: true, status: true, teacherProfile: { select: { teacherNumber: true, title: true, department: true } }, teaching: { select: { courseId: true } } },
      });
      const rows = [];
      for (const t of teachers) {
        const ids = t.teaching.map((x) => x.courseId);
        const [students, classes, pending] = await Promise.all([
          prisma.enrollment.findMany({ where: { courseId: { in: ids }, status: "ACTIVE" }, distinct: ["studentId"], select: { studentId: true } }),
          prisma.liveClass.count({ where: { teacherId: t.id, status: "COMPLETED", ...(from || to ? { startTime: { gte: from, lte: to } } : {}) } }),
          prisma.submission.count({ where: { status: "SUBMITTED", assignment: { courseId: { in: ids } } } }),
        ]);
        rows.push({ teacherNumber: t.teacherProfile?.teacherNumber ?? "", name: teacherLabel(t), email: t.email, department: t.teacherProfile?.department ?? "", status: t.status, courses: ids.length, students: students.length, classesHeld: classes, pendingGrading: pending });
      }
      return {
        ...base,
        title: "Teacher report",
        columns: [
          { key: "teacherNumber", label: "Teacher ID" },
          { key: "name", label: "Name" },
          { key: "email", label: "Email" },
          { key: "department", label: "Department" },
          { key: "status", label: "Status" },
          { key: "courses", label: "Courses", type: "number" },
          { key: "students", label: "Students", type: "number" },
          { key: "classesHeld", label: "Classes held", type: "number" },
          { key: "pendingGrading", label: "Pending grading", type: "number" },
        ],
        rows,
        summary: { teachers: rows.length },
      };
    }

    case "courses": {
      const list = await prisma.course.findMany({
        where: courseFilter ? { id: courseFilter } : {},
        orderBy: { title: "asc" },
        select: { id: true, title: true, code: true, status: true, credits: true, teachers: { where: { isPrimary: true }, take: 1, select: { teacher: { select: { firstName: true, lastName: true, teacherProfile: { select: { title: true } } } } } }, courseProgress: { select: { progressPercentage: true } }, _count: { select: { enrollments: { where: { status: "ACTIVE" } }, assignments: true, liveClasses: true } } },
      });
      const rows = [];
      for (const c of list) {
        const [att, grades] = await Promise.all([
          attendanceSummary({ liveClass: { courseId: c.id } }),
          prisma.grade.findMany({ where: { publishedAt: { not: null }, submission: { assignment: { courseId: c.id } } }, select: { percentage: true } }),
        ]);
        rows.push({
          code: c.code,
          title: c.title,
          teacher: c.teachers[0] ? teacherLabel(c.teachers[0].teacher) : "",
          status: c.status,
          credits: c.credits,
          students: c._count.enrollments,
          classes: c._count.liveClasses,
          assignments: c._count.assignments,
          progress: avg(c.courseProgress.map((p) => p.progressPercentage)) ?? 0,
          attendance: att.rate,
          averageScore: avg(grades.map((g) => g.percentage)),
        });
      }
      return {
        ...base,
        title: "Course report",
        columns: [
          { key: "code", label: "Code" },
          { key: "title", label: "Course" },
          { key: "teacher", label: "Teacher" },
          { key: "status", label: "Status" },
          { key: "credits", label: "Credits", type: "number" },
          { key: "students", label: "Students", type: "number" },
          { key: "classes", label: "Classes", type: "number" },
          { key: "assignments", label: "Assignments", type: "number" },
          { key: "progress", label: "Avg. progress", type: "percent" },
          { key: "attendance", label: "Attendance", type: "percent" },
          { key: "averageScore", label: "Avg. score", type: "percent" },
        ],
        rows,
        summary: { courses: rows.length, students: rows.reduce((s, r) => s + r.students, 0) },
      };
    }

    case "attendance": {
      const records = await prisma.attendance.findMany({
        where: {
          ...(q.studentId ? { studentId: q.studentId } : {}),
          liveClass: { ...(courseFilter ? { courseId: courseFilter } : {}), ...(from || to ? { startTime: { gte: from, lte: to } } : {}) },
        },
        orderBy: [{ liveClass: { startTime: "desc" } }],
        take: 20_000,
        select: { status: true, note: true, student: { select: { firstName: true, lastName: true, studentProfile: { select: { studentNumber: true } } } }, liveClass: { select: { title: true, startTime: true, course: { select: { code: true } } } } },
      });
      const settings = await getSystemSettings();
      const counts = { present: 0, late: 0, absent: 0, excused: 0 };
      for (const r of records) counts[r.status.toLowerCase() as keyof typeof counts]++;
      const eligible = counts.present + counts.late + counts.absent + (settings.attendance.excludeExcused ? 0 : counts.excused);
      const attended = counts.present + (settings.attendance.lateCountsAsPresent ? counts.late : 0);
      return {
        ...base,
        title: "Attendance report",
        columns: [
          { key: "date", label: "Date", type: "date" },
          { key: "course", label: "Course" },
          { key: "class", label: "Class" },
          { key: "studentNumber", label: "Student ID" },
          { key: "student", label: "Student" },
          { key: "status", label: "Status" },
          { key: "note", label: "Note" },
        ],
        rows: records.map((r) => ({ date: r.liveClass.startTime, course: r.liveClass.course.code, class: r.liveClass.title, studentNumber: r.student.studentProfile?.studentNumber ?? "", student: fullName(r.student), status: r.status, note: r.note ?? "" })),
        summary: { records: records.length, ...counts, rate: eligible ? Math.round((attended / eligible) * 100) : null },
      };
    }

    case "assignments": {
      const list = await prisma.assignment.findMany({
        where: { ...(courseFilter ? { courseId: courseFilter } : {}), ...(from || to ? { dueDate: { gte: from, lte: to } } : {}) },
        orderBy: { dueDate: "desc" },
        select: { title: true, dueDate: true, status: true, priority: true, maximumMarks: true, courseId: true, course: { select: { code: true } }, submissions: { select: { status: true, isLate: true, grade: { select: { percentage: true } } } } },
      });
      const enrolled = new Map(
        (await prisma.enrollment.groupBy({ by: ["courseId"], where: { status: "ACTIVE", courseId: { in: [...new Set(list.map((a) => a.courseId))] } }, _count: { _all: true } })).map((e) => [e.courseId, e._count._all]),
      );
      const rows = list.map((a) => {
        const submitted = a.submissions.filter((s) => s.status === "SUBMITTED" || s.status === "GRADED");
        return {
          course: a.course.code,
          title: a.title,
          dueDate: a.dueDate,
          status: a.status,
          priority: a.priority,
          maximumMarks: a.maximumMarks,
          students: enrolled.get(a.courseId) ?? 0,
          submitted: submitted.length,
          late: submitted.filter((s) => s.isLate).length,
          graded: a.submissions.filter((s) => s.status === "GRADED").length,
          averageScore: avg(a.submissions.map((s) => s.grade?.percentage).filter((v): v is number => v !== undefined)),
        };
      });
      return {
        ...base,
        title: "Assignment report",
        columns: [
          { key: "course", label: "Course" },
          { key: "title", label: "Assignment" },
          { key: "dueDate", label: "Due", type: "date" },
          { key: "status", label: "Status" },
          { key: "priority", label: "Priority" },
          { key: "maximumMarks", label: "Max marks", type: "number" },
          { key: "students", label: "Students", type: "number" },
          { key: "submitted", label: "Submitted", type: "number" },
          { key: "late", label: "Late", type: "number" },
          { key: "graded", label: "Graded", type: "number" },
          { key: "averageScore", label: "Avg. score", type: "percent" },
        ],
        rows,
        summary: { assignments: rows.length },
      };
    }

    case "grades": {
      const grades = await prisma.grade.findMany({
        where: {
          ...(from || to ? { gradedAt: { gte: from, lte: to } } : {}),
          submission: { ...(q.studentId ? { studentId: q.studentId } : {}), ...(courseFilter ? { assignment: { courseId: courseFilter } } : {}) },
        },
        orderBy: { gradedAt: "desc" },
        take: 20_000,
        select: { marks: true, percentage: true, gradeLetter: true, gradePoints: true, publishedAt: true, gradedAt: true, submission: { select: { student: { select: { firstName: true, lastName: true, studentProfile: { select: { studentNumber: true } } } }, assignment: { select: { title: true, maximumMarks: true, course: { select: { code: true } } } } } } },
      });
      return {
        ...base,
        title: "Grade report",
        columns: [
          { key: "gradedAt", label: "Graded", type: "date" },
          { key: "course", label: "Course" },
          { key: "assignment", label: "Assignment" },
          { key: "studentNumber", label: "Student ID" },
          { key: "student", label: "Student" },
          { key: "marks", label: "Marks" },
          { key: "percentage", label: "Score", type: "percent" },
          { key: "letter", label: "Grade" },
          { key: "points", label: "Points", type: "number" },
          { key: "published", label: "Published" },
        ],
        rows: grades.map((g) => ({
          gradedAt: g.gradedAt,
          course: g.submission.assignment.course.code,
          assignment: g.submission.assignment.title,
          studentNumber: g.submission.student.studentProfile?.studentNumber ?? "",
          student: fullName(g.submission.student),
          marks: `${g.marks}/${g.submission.assignment.maximumMarks}`,
          percentage: g.percentage,
          letter: g.gradeLetter,
          points: g.gradePoints,
          published: g.publishedAt ? "Yes" : "No",
        })),
        summary: { grades: grades.length, averageScore: avg(grades.map((g) => g.percentage)) },
      };
    }

    case "progress": {
      const rows = await prisma.courseProgress.findMany({
        where: { ...(q.studentId ? { studentId: q.studentId } : {}), ...(courseFilter ? { courseId: courseFilter } : {}), course: { enrollments: { some: { status: { not: "DROPPED" } } } } },
        orderBy: [{ course: { code: "asc" } }, { student: { firstName: "asc" } }],
        take: 20_000,
        select: { progressPercentage: true, completedLessons: true, inProgressLessons: true, totalLessons: true, lastActivityAt: true, student: { select: { firstName: true, lastName: true, studentProfile: { select: { studentNumber: true } } } }, course: { select: { code: true, title: true } } },
      });
      return {
        ...base,
        title: "Progress report",
        columns: [
          { key: "course", label: "Course" },
          { key: "studentNumber", label: "Student ID" },
          { key: "student", label: "Student" },
          { key: "completed", label: "Completed lessons", type: "number" },
          { key: "inProgress", label: "In progress", type: "number" },
          { key: "total", label: "Total lessons", type: "number" },
          { key: "progress", label: "Progress", type: "percent" },
          { key: "lastActivity", label: "Last activity", type: "date" },
        ],
        rows: rows.map((r) => ({ course: r.course.code, studentNumber: r.student.studentProfile?.studentNumber ?? "", student: fullName(r.student), completed: r.completedLessons, inProgress: r.inProgressLessons, total: r.totalLessons, progress: r.progressPercentage, lastActivity: r.lastActivityAt })),
        summary: { rows: rows.length, averageProgress: avg(rows.map((r) => r.progressPercentage)) },
      };
    }
  }
}

// ---------------------------------------------------------------------------
// Export formats
// ---------------------------------------------------------------------------

function cell(value: unknown, type: ReportColumn["type"], timeZone: string) {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return type === "date" ? value.toLocaleString("en-IN", { timeZone, dateStyle: "medium", timeStyle: "short" }) : value.toISOString();
  if (type === "percent" && typeof value === "number") return `${value}%`;
  return String(value);
}

/** CSV with formula-injection protection for spreadsheet apps. */
export function toCsv(report: Report, timeZone: string) {
  const escape = (v: string) => {
    const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const lines = [report.columns.map((c) => escape(c.label)).join(",")];
  for (const row of report.rows) lines.push(report.columns.map((c) => escape(cell(row[c.key], c.type, timeZone))).join(","));
  return Buffer.from(`\uFEFF${lines.join("\r\n")}\r\n`, "utf8");
}

export async function toXlsx(report: Report, timeZone: string, institution: string) {
  const wb = new ExcelJS.Workbook();
  wb.creator = institution;
  wb.created = report.generatedAt;
  const ws = wb.addWorksheet(report.title.slice(0, 31));
  ws.columns = report.columns.map((c) => ({ header: c.label, key: c.key, width: Math.max(12, c.label.length + 4) }));
  ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF4F46E5" } };
  for (const row of report.rows) {
    const values: Record<string, unknown> = {};
    for (const c of report.columns) {
      const v = row[c.key];
      values[c.key] = c.type === "number" || c.type === "percent" ? (typeof v === "number" ? v : null) : cell(v, c.type, timeZone);
    }
    ws.addRow(values);
  }
  ws.views = [{ state: "frozen", ySplit: 1 }];
  const summary = wb.addWorksheet("Summary");
  summary.addRow(["Report", report.title]);
  summary.addRow(["Generated", report.generatedAt.toLocaleString("en-IN", { timeZone })]);
  for (const [k, v] of Object.entries(report.summary)) summary.addRow([k, v ?? ""]);
  summary.getColumn(1).width = 24;
  summary.getColumn(2).width = 32;
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export function toPdf(report: Report, timeZone: string, institution: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", layout: report.columns.length > 7 ? "landscape" : "portrait", margin: 36, info: { Title: report.title, Author: institution } });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.fillColor("#4F46E5").fontSize(18).text(institution);
    doc.fillColor("#111827").fontSize(14).text(report.title);
    doc.fillColor("#6B7280").fontSize(9).text(`Generated ${report.generatedAt.toLocaleString("en-IN", { timeZone })}`);
    doc.moveDown(0.5);
    const summary = Object.entries(report.summary).map(([k, v]) => `${k}: ${v ?? "—"}`).join("   ·   ");
    if (summary) doc.fillColor("#111827").fontSize(9).text(summary);
    doc.moveDown(0.8);

    const width = doc.page.width - 72;
    const colWidth = width / report.columns.length;
    const header = () => {
      const y = doc.y;
      doc.rect(36, y - 2, width, 16).fill("#EEF2FF");
      doc.fillColor("#3730A3").fontSize(8);
      report.columns.forEach((c, i) => doc.text(c.label, 38 + i * colWidth, y + 2, { width: colWidth - 4, ellipsis: true, lineBreak: false }));
      doc.y = y + 18;
    };
    header();
    doc.fillColor("#111827").fontSize(8);
    for (const row of report.rows) {
      if (doc.y > doc.page.height - 60) {
        doc.addPage();
        header();
        doc.fillColor("#111827").fontSize(8);
      }
      const y = doc.y;
      report.columns.forEach((c, i) => doc.text(cell(row[c.key], c.type, timeZone), 38 + i * colWidth, y, { width: colWidth - 4, ellipsis: true, lineBreak: false }));
      doc.y = y + 14;
    }
    if (!report.rows.length) doc.fillColor("#6B7280").text("No records for the selected filters.");
    doc.end();
  });
}

