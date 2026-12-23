import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { dayBounds, formatInZone, todayKey } from "@/lib/dates";
import type {
  AttendanceSummary,
  Course,
  CourseProgressRow,
  LearningSnapshot,
  LiveClass,
  PerformancePoint,
} from "@/lib/types";

type Client = SupabaseClient;

export interface TeacherRef {
  id: string;
  full_name: string;
  avatar_url: string | null;
}

/** Teachers for each course id. */
export async function getTeachersByCourse(supabase: Client, courseIds: string[]) {
  const map = new Map<string, TeacherRef[]>();
  if (!courseIds.length) return map;
  const { data } = await supabase
    .from("course_teachers")
    .select("course_id, teacher:profiles!course_teachers_teacher_id_fkey(id, full_name, avatar_url)")
    .in("course_id", courseIds);
  for (const row of (data ?? []) as unknown as { course_id: string; teacher: TeacherRef | null }[]) {
    if (!row.teacher) continue;
    map.set(row.course_id, [...(map.get(row.course_id) ?? []), row.teacher]);
  }
  return map;
}

export async function getCoursesByIds(supabase: Client, ids: string[]) {
  if (!ids.length) return new Map<string, Course>();
  const { data } = await supabase.from("courses").select("*").in("id", ids);
  return new Map(((data ?? []) as Course[]).map((c) => [c.id, c]));
}

export interface ScheduleItem extends LiveClass {
  course: Pick<Course, "id" | "title" | "code" | "color" | "icon"> | null;
  teacher: TeacherRef | null;
}

const classSelect =
  "*, course:courses(id, title, code, color, icon), teacher:profiles!live_classes_teacher_id_fkey(id, full_name, avatar_url)";

/** Live classes in a time window visible to the current user (RLS scoped). */
export async function getClassesBetween(
  supabase: Client,
  start: Date,
  end: Date,
  options: { courseIds?: string[]; teacherId?: string; includeCancelled?: boolean } = {},
) {
  let query = supabase
    .from("live_classes")
    .select(classSelect)
    .gte("start_time", start.toISOString())
    .lt("start_time", end.toISOString())
    .order("start_time", { ascending: true });
  if (options.courseIds) query = query.in("course_id", options.courseIds.length ? options.courseIds : ["00000000-0000-0000-0000-000000000000"]);
  if (options.teacherId) query = query.eq("teacher_id", options.teacherId);
  if (!options.includeCancelled) query = query.neq("status", "cancelled");
  const { data } = await query;
  return (data ?? []) as unknown as ScheduleItem[];
}

export async function getTodaysClasses(
  supabase: Client,
  timeZone: string,
  options: { courseIds?: string[]; teacherId?: string } = {},
) {
  const { start, end } = dayBounds(todayKey(timeZone), timeZone);
  return getClassesBetween(supabase, start, end, options);
}

export async function getClassById(supabase: Client, id: string) {
  const { data } = await supabase.from("live_classes").select(classSelect).eq("id", id).maybeSingle();
  return (data as unknown as ScheduleItem | null) ?? null;
}

export async function getCourseProgress(supabase: Client, params: { studentId?: string; courseId?: string } = {}) {
  const { data } = await supabase.rpc("course_progress", {
    p_student: params.studentId ?? null,
    p_course: params.courseId ?? null,
  });
  return ((data ?? []) as CourseProgressRow[]).map((row) => ({
    ...row,
    total_lessons: Number(row.total_lessons),
    completed_lessons: Number(row.completed_lessons),
    in_progress_lessons: Number(row.in_progress_lessons),
    progress: Number(row.progress),
  }));
}

export type SnapshotPeriod = "week" | "last-week" | "last-month";

export const snapshotPeriods: { value: SnapshotPeriod; label: string }[] = [
  { value: "week", label: "This Week" },
  { value: "last-week", label: "Last Week" },
  { value: "last-month", label: "Last Month" },
];

export function parseSnapshotPeriod(value: unknown): SnapshotPeriod {
  return snapshotPeriods.some((p) => p.value === value) ? (value as SnapshotPeriod) : "week";
}

/** Lesson completion as of the end of the selected period. */
export async function getLearningSnapshot(
  supabase: Client,
  period: SnapshotPeriod,
  params: { studentId?: string; courseId?: string } = {},
) {
  const offsetDays = period === "last-week" ? 7 : period === "last-month" ? 30 : 0;
  const asOf = new Date(Date.now() - offsetDays * 86_400_000);
  const { data } = await supabase.rpc("learning_snapshot", {
    p_as_of: asOf.toISOString(),
    p_student: params.studentId ?? null,
    p_course: params.courseId ?? null,
  });
  const row = ((data ?? [])[0] ?? { total_lessons: 0, completed: 0, in_progress: 0, not_started: 0 }) as LearningSnapshot;
  const total = Number(row.total_lessons);
  const pct = (n: number) => (total ? Math.round((Number(n) / total) * 100) : 0);
  const completed = pct(row.completed);
  const inProgress = pct(row.in_progress);
  return {
    total,
    completed,
    inProgress,
    notStarted: total ? Math.max(0, 100 - completed - inProgress) : 0,
  };
}

export async function getAttendanceSummary(
  supabase: Client,
  params: { fromDays?: number; studentId?: string; courseId?: string; timeZone: string },
) {
  const from =
    params.fromDays != null
      ? formatInZone(new Date(Date.now() - params.fromDays * 86_400_000), "yyyy-MM-dd", params.timeZone)
      : null;
  const { data } = await supabase.rpc("attendance_summary", {
    p_from: from,
    p_student: params.studentId ?? null,
    p_course: params.courseId ?? null,
  });
  const row = ((data ?? [])[0] ?? {}) as Partial<AttendanceSummary>;
  return {
    present: Number(row.present ?? 0),
    absent: Number(row.absent ?? 0),
    late: Number(row.late ?? 0),
    excused: Number(row.excused ?? 0),
    total: Number(row.total ?? 0),
    rate: Number(row.rate ?? 0),
  };
}

export type PerformanceRange = "month" | "quarter" | "year";

export const performanceRanges: { value: PerformanceRange; label: string }[] = [
  { value: "month", label: "This Month" },
  { value: "quarter", label: "Last 3 Months" },
  { value: "year", label: "This Year" },
];

export function parsePerformanceRange(value: unknown): PerformanceRange {
  return performanceRanges.some((r) => r.value === value) ? (value as PerformanceRange) : "month";
}

/** Average grade (%) per bucket — weekly for a month/quarter, monthly for a year. */
export async function getPerformanceSeries(
  supabase: Client,
  range: PerformanceRange,
  timeZone: string,
  params: { studentId?: string; courseId?: string } = {},
) {
  const config = {
    month: { step: "7 days", points: 5, pattern: "d MMM" },
    quarter: { step: "7 days", points: 13, pattern: "d MMM" },
    year: { step: "30 days", points: 12, pattern: "MMM" },
  }[range];
  const { data } = await supabase.rpc("performance_series", {
    p_to: new Date().toISOString(),
    p_step: config.step,
    p_points: config.points,
    p_student: params.studentId ?? null,
    p_course: params.courseId ?? null,
  });
  return ((data ?? []) as PerformancePoint[]).map((p) => ({
    label: formatInZone(p.bucket_end, config.pattern, timeZone),
    value: p.average == null ? null : Number(p.average),
  }));
}

/** Signed URL (or passthrough for external links) for a stored file reference. */
export async function resolveFileUrl(supabase: Client, value: string | null | undefined, expiresIn = 3600) {
  if (!value) return null;
  if (/^https?:\/\//i.test(value) || value.startsWith("/")) return value;
  const [bucket, ...rest] = value.split("/");
  const path = rest.join("/");
  if (!bucket || !path) return null;
  if (bucket === "avatars") {
    return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
  }
  const { data } = await supabase.storage.from(bucket).createSignedUrl(path, expiresIn);
  return data?.signedUrl ?? null;
}
