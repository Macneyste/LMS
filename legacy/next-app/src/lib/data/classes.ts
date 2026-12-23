import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ScheduleItem } from "./common";

const classSelect =
  "*, course:courses(id, title, code, color, icon), teacher:profiles!live_classes_teacher_id_fkey(id, full_name, avatar_url)";

export type ClassTab = "upcoming" | "active" | "recorded" | "past";

export function classState(item: Pick<ScheduleItem, "status" | "start_time" | "end_time">, now = Date.now()) {
  if (item.status === "cancelled") return "cancelled" as const;
  if (item.status === "completed") return "completed" as const;
  const start = new Date(item.start_time).getTime();
  const end = new Date(item.end_time).getTime();
  if (item.status === "live" || (now >= start && now < end)) return "live" as const;
  if (now >= end) return "completed" as const;
  return "scheduled" as const;
}

/** Classes for a tab, scoped by RLS (and optionally by teacher). */
export async function getClassesForTab(
  supabase: SupabaseClient,
  tab: ClassTab,
  options: { teacherId?: string; courseIds?: string[]; limit?: number } = {},
) {
  const now = new Date();
  let query = supabase.from("live_classes").select(classSelect);
  if (options.teacherId) query = query.eq("teacher_id", options.teacherId);
  if (options.courseIds) query = query.in("course_id", options.courseIds.length ? options.courseIds : ["00000000-0000-0000-0000-000000000000"]);

  if (tab === "upcoming") {
    query = query.gte("start_time", now.toISOString()).neq("status", "cancelled").neq("status", "completed").order("start_time");
  } else if (tab === "active") {
    // Explicitly live, or scheduled and currently inside the time window.
    query = query
      .or(`status.eq.live,and(status.eq.scheduled,start_time.lte.${now.toISOString()},end_time.gt.${now.toISOString()})`)
      .order("start_time");
  } else if (tab === "recorded") {
    query = query.not("recording_url", "is", null).order("start_time", { ascending: false });
  } else {
    query = query.lt("end_time", now.toISOString()).order("start_time", { ascending: false });
  }

  const { data } = await query.limit(options.limit ?? 60);
  return (data ?? []) as unknown as ScheduleItem[];
}
