import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Course, CourseOverviewRow } from "@/lib/types";
import { getTeachersByCourse } from "./common";

type Client = SupabaseClient;

export interface ManagedCourse extends Course {
  students: number;
  averageProgress: number;
  completedStudents: number;
  modules: number;
  lessons: number;
  teachers: { id: string; full_name: string; avatar_url: string | null }[];
}

export async function getCourseOverview(supabase: Client) {
  const { data } = await supabase.rpc("course_overview");
  return new Map(
    ((data ?? []) as CourseOverviewRow[]).map((r) => [
      r.course_id,
      { students: Number(r.enrolled_students), averageProgress: Number(r.average_progress), completed: Number(r.completed_students) },
    ]),
  );
}

/** Courses visible to the user (teachers: assigned; admins: all), with stats. */
export async function getManagedCourses(supabase: Client, options: { teacherId?: string; includeArchived?: boolean } = {}) {
  let ids: string[] | null = null;
  if (options.teacherId) {
    const { data } = await supabase.from("course_teachers").select("course_id").eq("teacher_id", options.teacherId);
    ids = (data ?? []).map((r) => r.course_id as string);
    if (!ids.length) return [] as ManagedCourse[];
  }
  let query = supabase.from("courses").select("*, modules(id, lessons(count))").order("title");
  if (ids) query = query.in("id", ids);
  if (!options.includeArchived) query = query.neq("status", "archived");
  const { data } = await query;
  type Row = Course & { modules: { id: string; lessons: { count: number }[] }[] };
  const rows = (data ?? []) as unknown as Row[];
  const [overview, teachers] = await Promise.all([getCourseOverview(supabase), getTeachersByCourse(supabase, rows.map((r) => r.id))]);
  return rows.map(({ modules, ...course }) => {
    const o = overview.get(course.id);
    return {
      ...course,
      students: o?.students ?? 0,
      averageProgress: o?.averageProgress ?? 0,
      completedStudents: o?.completed ?? 0,
      modules: modules.length,
      lessons: modules.reduce((sum, m) => sum + (m.lessons[0]?.count ?? 0), 0),
      teachers: teachers.get(course.id) ?? [],
    } satisfies ManagedCourse;
  });
}

export interface PendingSubmission {
  id: string;
  submitted_at: string | null;
  student: { id: string; full_name: string; avatar_url: string | null } | null;
  assignment: { id: string; title: string; due_date: string; course: { title: string; code: string; color: string; icon: string } | null } | null;
}

/** Submitted (ungraded) work across the given courses, oldest first. */
export async function getPendingSubmissions(supabase: Client, courseIds: string[], limit = 50) {
  if (!courseIds.length) return [] as PendingSubmission[];
  const { data } = await supabase
    .from("submissions")
    .select(
      "id, submitted_at, student:profiles!submissions_student_id_fkey(id, full_name, avatar_url), assignment:assignments!inner(id, title, due_date, course_id, course:courses(title, code, color, icon))",
    )
    .eq("status", "submitted")
    .in("assignment.course_id", courseIds)
    .order("submitted_at", { ascending: true })
    .limit(limit);
  return (data ?? []) as unknown as PendingSubmission[];
}

export async function countPendingSubmissions(supabase: Client, courseIds: string[]) {
  if (!courseIds.length) return 0;
  const { count } = await supabase
    .from("submissions")
    .select("id, assignment:assignments!inner(course_id)", { count: "exact", head: true })
    .eq("status", "submitted")
    .in("assignment.course_id", courseIds);
  return count ?? 0;
}

export interface StudentOverviewRow {
  student_id: string;
  courses: number;
  average_progress: number;
  attendance_rate: number | null;
  average_grade: number | null;
  last_activity: string | null;
}

/** Per-student progress, attendance and grade averages (RLS-scoped). */
export async function getStudentOverview(supabase: Client, courseId?: string) {
  const { data } = await supabase.rpc("student_overview", { p_course: courseId ?? null });
  return new Map(
    ((data ?? []) as StudentOverviewRow[]).map((r) => [
      r.student_id,
      {
        ...r,
        courses: Number(r.courses),
        average_progress: Number(r.average_progress),
        attendance_rate: r.attendance_rate == null ? null : Number(r.attendance_rate),
        average_grade: r.average_grade == null ? null : Number(r.average_grade),
      },
    ]),
  );
}
