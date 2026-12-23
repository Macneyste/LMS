import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { GradeSummaryRow } from "@/lib/types";

export async function getGradeSummary(supabase: SupabaseClient, params: { studentId?: string; courseId?: string } = {}) {
  const { data } = await supabase.rpc("grade_summary", {
    p_student: params.studentId ?? null,
    p_course: params.courseId ?? null,
  });
  return ((data ?? []) as GradeSummaryRow[]).map((r) => ({
    ...r,
    graded_count: Number(r.graded_count),
    average_percent: Number(r.average_percent),
    grade_points: Number(r.grade_points),
  }));
}

/** GPA on a 10-point scale = mean of course grade points. */
export function computeGpa(rows: { grade_points: number }[]) {
  if (!rows.length) return null;
  return Math.round((rows.reduce((sum, r) => sum + r.grade_points, 0) / rows.length) * 10) / 10;
}

export function gpaLabel(gpa: number | null) {
  if (gpa == null) return "No grades yet";
  if (gpa >= 8.5) return "Excellent";
  if (gpa >= 7.5) return "Very Good";
  if (gpa >= 6.5) return "Good";
  if (gpa >= 5) return "Satisfactory";
  return "Needs Improvement";
}

export async function getClassAverages(supabase: SupabaseClient, courseIds: string[]) {
  if (!courseIds.length) return new Map<string, number>();
  const { data } = await supabase.rpc("course_class_average", { p_course_ids: courseIds });
  return new Map(((data ?? []) as { course_id: string; average_points: number }[]).map((r) => [r.course_id, Number(r.average_points)]));
}
