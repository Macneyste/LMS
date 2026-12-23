import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Role } from "@/lib/types";
import { dateKey } from "@/lib/dates";
import { classState } from "./classes";
import { getClassesBetween } from "./common";

export interface CalendarEvent {
  id: string;
  kind: "class" | "assignment" | "plan";
  title: string;
  subtitle: string;
  start: string;
  end: string | null;
  href: string;
  color: string;
  icon: string;
  live: boolean;
  day: string;
}

/** Live classes, assignment deadlines and (for students) study plans in a window. */
export async function getCalendarEvents(
  supabase: SupabaseClient,
  start: Date,
  end: Date,
  ctx: { role: Role; userId: string; timeZone: string },
) {
  const base = `/${ctx.role}`;
  const [classes, { data: assignments }, plans] = await Promise.all([
    getClassesBetween(supabase, start, end, {
      includeCancelled: false,
      teacherId: ctx.role === "teacher" ? ctx.userId : undefined,
    }),
    supabase
      .from("assignments")
      .select("id, title, due_date, course:courses(id, title, code, color, icon)")
      .gte("due_date", start.toISOString())
      .lt("due_date", end.toISOString())
      .order("due_date"),
    ctx.role === "student"
      ? supabase
          .from("study_plans")
          .select("id, title, start_time, end_time, status, course:courses(id, title, color, icon)")
          .eq("student_id", ctx.userId)
          .gte("start_time", start.toISOString())
          .lt("start_time", end.toISOString())
          .order("start_time")
          .then((r) => r.data ?? [])
      : Promise.resolve([]),
  ]);

  type CourseRef = { id: string; title: string; code?: string; color: string; icon: string } | null;
  const events: CalendarEvent[] = [
    ...classes.map((c) => ({
      id: c.id,
      kind: "class" as const,
      title: c.course?.title ?? c.title,
      subtitle: c.title,
      start: c.start_time,
      end: c.end_time,
      href: `${base}/live-classes/${c.id}`,
      color: c.course?.color ?? "purple",
      icon: c.course?.icon ?? "book",
      live: true,
      day: dateKey(c.start_time, ctx.timeZone),
    })),
    ...((assignments ?? []) as unknown as { id: string; title: string; due_date: string; course: CourseRef }[]).map((a) => ({
      id: a.id,
      kind: "assignment" as const,
      title: `${a.course?.code ?? ""} Assignment Due`.trim(),
      subtitle: a.title,
      start: a.due_date,
      end: null,
      href: `${base}/assignments/${a.id}`,
      color: "orange",
      icon: a.course?.icon ?? "book",
      live: false,
      day: dateKey(a.due_date, ctx.timeZone),
    })),
    ...(plans as unknown as { id: string; title: string; start_time: string; end_time: string; course: CourseRef }[]).map((p) => ({
      id: p.id,
      kind: "plan" as const,
      title: p.title,
      subtitle: p.course ? "Study session" : "Personal plan",
      start: p.start_time,
      end: p.end_time,
      href: `/student/planner/${p.id}/edit`,
      color: p.course?.color ?? "blue",
      icon: p.course?.icon ?? "book",
      live: false,
      day: dateKey(p.start_time, ctx.timeZone),
    })),
  ];
  return events.sort((a, b) => a.start.localeCompare(b.start));
}

export { classState };
