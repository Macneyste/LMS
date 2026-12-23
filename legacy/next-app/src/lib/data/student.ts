import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Course, EnrollmentStatus, StudyGoal, StudyStreak } from "@/lib/types";
import { dateKey, shiftDateKey, todayKey } from "@/lib/dates";
import { getCourseProgress, getTeachersByCourse, type TeacherRef } from "./common";

type Client = SupabaseClient;

export interface StudentCourse extends Course {
  enrollmentStatus: EnrollmentStatus;
  progress: number;
  totalLessons: number;
  completedLessons: number;
  lastActivity: string | null;
  teachers: TeacherRef[];
}

/** Courses the student is enrolled in, most recently studied first. */
export async function getStudentCourses(supabase: Client, studentId: string) {
  const { data: enrollments } = await supabase
    .from("enrollments")
    .select("status, course:courses(*)")
    .eq("student_id", studentId)
    .neq("status", "dropped");

  const rows = (enrollments ?? []) as unknown as { status: EnrollmentStatus; course: Course | null }[];
  const courses = rows.filter((r) => r.course && r.course.status !== "draft");
  const ids = courses.map((r) => r.course!.id);
  const [progress, teachers] = await Promise.all([
    getCourseProgress(supabase, { studentId }),
    getTeachersByCourse(supabase, ids),
  ]);
  const byCourse = new Map(progress.map((p) => [p.course_id, p]));

  return courses
    .map(({ status, course }) => {
      const p = byCourse.get(course!.id);
      return {
        ...course!,
        enrollmentStatus: status,
        progress: p?.progress ?? 0,
        totalLessons: p?.total_lessons ?? 0,
        completedLessons: p?.completed_lessons ?? 0,
        lastActivity: p?.last_activity ?? null,
        teachers: teachers.get(course!.id) ?? [],
      } satisfies StudentCourse;
    })
    .sort((a, b) => {
      if (a.enrollmentStatus !== b.enrollmentStatus) return a.enrollmentStatus === "active" ? -1 : 1;
      return (b.lastActivity ?? "").localeCompare(a.lastActivity ?? "");
    });
}

export interface ContinueLearning {
  lessonId: string;
  lessonTitle: string;
  courseId: string;
  courseTitle: string;
  progress: number;
}

/** The most recently touched unfinished lesson. */
export async function getContinueLearning(supabase: Client, studentId: string): Promise<ContinueLearning | null> {
  const { data } = await supabase
    .from("lesson_progress")
    .select("lesson_id, progress_percentage, lesson:lessons(id, title, module:modules(course:courses(id, title, status)))")
    .eq("student_id", studentId)
    .eq("completed", false)
    .order("updated_at", { ascending: false })
    .limit(5);

  type Row = {
    lesson_id: string;
    progress_percentage: number;
    lesson: { id: string; title: string; module: { course: { id: string; title: string; status: string } | null } | null } | null;
  };
  const row = ((data ?? []) as unknown as Row[]).find((r) => r.lesson?.module?.course && r.lesson.module.course.status !== "archived");
  if (!row?.lesson?.module?.course) return null;
  return {
    lessonId: row.lesson.id,
    lessonTitle: row.lesson.title,
    courseId: row.lesson.module.course.id,
    courseTitle: row.lesson.module.course.title,
    progress: Math.round(Number(row.progress_percentage)),
  };
}

export async function getActiveGoals(supabase: Client, studentId: string, limit = 2) {
  const { data } = await supabase
    .from("study_goals")
    .select("*")
    .eq("student_id", studentId)
    .eq("status", "active")
    .order("target_date", { ascending: true })
    .limit(limit);
  return (data ?? []) as StudyGoal[];
}

export async function getGoalCompletion(supabase: Client, studentId: string) {
  const { data } = await supabase.from("study_goals").select("status").eq("student_id", studentId).neq("status", "archived");
  const rows = data ?? [];
  const done = rows.filter((g) => g.status === "completed").length;
  return { done, total: rows.length, percent: rows.length ? Math.round((done / rows.length) * 100) : 0 };
}

/** Current streak — a streak is broken if the last activity was before yesterday. */
export async function getStreak(supabase: Client, studentId: string, timeZone: string) {
  const { data } = await supabase.from("study_streaks").select("*").eq("student_id", studentId).maybeSingle();
  const streak = data as StudyStreak | null;
  if (!streak?.last_activity_date) return { current: 0, longest: streak?.longest_streak ?? 0 };
  const today = todayKey(timeZone);
  const alive = streak.last_activity_date >= shiftDateKey(today, -1);
  return { current: alive ? streak.current_streak : 0, longest: streak.longest_streak };
}

/** Assignments not yet handed in, soonest first. */
export async function getPendingAssignments(supabase: Client, studentId: string, courseIds: string[]) {
  if (!courseIds.length) return [];
  const [{ data: assignments }, { data: submissions }] = await Promise.all([
    supabase
      .from("assignments")
      .select("*, course:courses(id, title, code, color, icon)")
      .in("course_id", courseIds)
      .order("due_date", { ascending: true }),
    supabase.from("submissions").select("assignment_id, status, progress_percentage").eq("student_id", studentId),
  ]);
  const subs = new Map((submissions ?? []).map((s) => [s.assignment_id as string, s]));
  return ((assignments ?? []) as { id: string; due_date: string }[])
    .map((a) => ({ ...a, submission: subs.get(a.id) ?? null }))
    .filter((a) => !a.submission || a.submission.status === "in_progress");
}

export function dueWithinDays(dueDate: string, days: number, timeZone: string) {
  const today = todayKey(timeZone);
  const due = dateKey(dueDate, timeZone);
  return due >= today && due <= shiftDateKey(today, days);
}
