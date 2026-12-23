import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { SubmissionStatus } from "@/lib/types";
import { getGradeSummary } from "./grades";

export interface Gradebook {
  assignments: { id: string; title: string; due_date: string; total_marks: number }[];
  students: {
    id: string;
    full_name: string;
    avatar_url: string | null;
    email: string;
    cells: Record<string, { status: SubmissionStatus; marks: number | null; submissionId: string }>;
    average: number | null;
    points: number | null;
    letter: string | null;
  }[];
}

/** Students × assignments matrix for one course (RLS-scoped). */
export async function getGradebook(supabase: SupabaseClient, courseId: string): Promise<Gradebook> {
  const [{ data: assignments }, { data: enrolled }, { data: subs }, summary] = await Promise.all([
    supabase.from("assignments").select("id, title, due_date, total_marks").eq("course_id", courseId).order("due_date"),
    supabase
      .from("enrollments")
      .select("student:profiles!enrollments_student_id_fkey(id, full_name, avatar_url, email)")
      .eq("course_id", courseId)
      .in("status", ["active", "completed"]),
    supabase
      .from("submissions")
      .select("id, assignment_id, student_id, status, grade:grades(marks), assignment:assignments!inner(course_id)")
      .eq("assignment.course_id", courseId)
      .limit(5000),
    getGradeSummary(supabase, { courseId }),
  ]);
  const byStudent = new Map(summary.map((s) => [s.student_id, s]));
  type Sub = { id: string; assignment_id: string; student_id: string; status: SubmissionStatus; grade: { marks: number } | { marks: number }[] | null };
  const cells = new Map<string, Gradebook["students"][number]["cells"]>();
  for (const s of (subs ?? []) as unknown as Sub[]) {
    const g = Array.isArray(s.grade) ? s.grade[0] : s.grade;
    const row = cells.get(s.student_id) ?? {};
    row[s.assignment_id] = { status: s.status, marks: g ? Number(g.marks) : null, submissionId: s.id };
    cells.set(s.student_id, row);
  }
  const students = ((enrolled ?? []) as unknown as { student: { id: string; full_name: string; avatar_url: string | null; email: string } | null }[])
    .map((e) => e.student)
    .filter((s): s is NonNullable<typeof s> => Boolean(s))
    .sort((a, b) => a.full_name.localeCompare(b.full_name))
    .map((s) => {
      const g = byStudent.get(s.id);
      return { ...s, cells: cells.get(s.id) ?? {}, average: g?.average_percent ?? null, points: g?.grade_points ?? null, letter: g?.letter ?? null };
    });
  return {
    assignments: ((assignments ?? []) as Gradebook["assignments"]).map((a) => ({ ...a, total_marks: Number(a.total_marks) })),
    students,
  };
}
