import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, CalendarPlus, Clock3, Video } from "lucide-react";
import { StudyGoalsCard } from "@/components/dashboard/study-goals-card";
import { Fab } from "@/components/layout/fab";
import { PageHeader } from "@/components/layout/page-header";
import { DaySelector } from "@/components/planner/day-selector";
import { PlanCheck, PlanMenu } from "@/components/planner/plan-actions";
import { StatusDot } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { requireRole } from "@/lib/auth";
import { classState } from "@/lib/data/classes";
import { getClassesBetween } from "@/lib/data/common";
import { getActiveGoals } from "@/lib/data/student";
import { dayBounds, formatInZone, formatTime, isValidDateKey, todayKey } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import type { PlanStatus } from "@/lib/types";
import { cn, shortTeacherName, toneOf } from "@/lib/utils";

export const metadata: Metadata = { title: "Study Planner" };

type PlanRow = {
  id: string;
  title: string;
  notes: string;
  start_time: string;
  end_time: string;
  status: PlanStatus;
  course: { title: string; color: string } | null;
};

type Entry =
  | { kind: "class"; id: string; start: string; end: string; title: string; subtitle: string; color: string; state: ReturnType<typeof classState> }
  | { kind: "plan"; id: string; start: string; end: string; title: string; subtitle: string; color: string; status: PlanStatus };

export default async function StudentPlanner({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const user = await requireRole("student");
  const tz = user.timeZone;
  const today = todayKey(tz);
  const raw = (await searchParams).date;
  const selected = isValidDateKey(raw) ? raw : today;
  const { start, end } = dayBounds(selected, tz);
  const supabase = await createClient();

  const [classes, { data: planData }, goals] = await Promise.all([
    getClassesBetween(supabase, start, end),
    supabase
      .from("study_plans")
      .select("id, title, notes, start_time, end_time, status, course:courses(title, color)")
      .eq("student_id", user.id)
      .gte("start_time", start.toISOString())
      .lt("start_time", end.toISOString())
      .order("start_time"),
    getActiveGoals(supabase, user.id, 3),
  ]);

  const entries: Entry[] = [
    ...classes.map((c) => ({
      kind: "class" as const,
      id: c.id,
      start: c.start_time,
      end: c.end_time,
      title: c.course?.title ?? c.title,
      subtitle: [c.title !== c.course?.title ? c.title : null, c.teacher ? shortTeacherName(c.teacher.full_name) : null]
        .filter(Boolean)
        .join(" · "),
      color: c.course?.color ?? "purple",
      state: classState(c),
    })),
    ...((planData ?? []) as unknown as PlanRow[]).map((p) => ({
      kind: "plan" as const,
      id: p.id,
      start: p.start_time,
      end: p.end_time,
      title: p.title,
      subtitle: [p.course?.title, p.notes].filter(Boolean).join(" · "),
      color: p.course?.color ?? "purple",
      status: p.status,
    })),
  ].sort((a, b) => a.start.localeCompare(b.start));

  const heading = selected === today ? "Today's Plan" : formatInZone(`${selected}T12:00:00Z`, "EEEE, dd MMM", "UTC");
  const planned = entries.filter((e) => e.kind === "plan");
  const donePlans = planned.filter((e) => e.kind === "plan" && e.status === "completed").length;

  return (
    <>
      <PageHeader
        title="Study Planner"
        subtitle="Plan your study sessions around your classes"
        backHref="/student/dashboard"
        action={
          <ButtonLink href={`/student/planner/new?date=${selected}`} size="sm">
            <CalendarPlus className="h-4 w-4" /> New plan
          </ButtonLink>
        }
        mobileAction={
          <Link href={`/student/calendar?date=${selected}`} aria-label="Open calendar" className="flex h-10 w-10 items-center justify-center rounded-xl text-ink hover:bg-primary-50">
            <CalendarDays className="h-5 w-5" />
          </Link>
        }
      />
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card className="p-4 sm:p-5">
            <div className="mb-4 flex items-center justify-between">
              <p className="text-[15px] font-semibold text-ink">{formatInZone(`${selected}T12:00:00Z`, "MMMM yyyy", "UTC")}</p>
              {selected !== today ? (
                <Link href="/student/planner" className="text-[13px] font-semibold text-primary hover:underline">
                  Today
                </Link>
              ) : null}
            </div>
            <DaySelector selected={selected} today={today} basePath="/student/planner" />
          </Card>

          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-semibold text-ink">{heading}</h2>
              {planned.length ? (
                <span className="text-xs font-medium text-muted">
                  {donePlans}/{planned.length} sessions done
                </span>
              ) : null}
            </div>
            {entries.length === 0 ? (
              <EmptyState
                icon={<CalendarDays />}
                title="Nothing planned"
                description="Add a study session to make the most of this day."
                action={
                  <ButtonLink href={`/student/planner/new?date=${selected}`} size="sm">
                    Add study plan
                  </ButtonLink>
                }
              />
            ) : (
              <ol className="space-y-3">
                {entries.map((e) => {
                  const tone = toneOf(e.color);
                  const done = e.kind === "plan" ? e.status === "completed" : e.state === "completed";
                  return (
                    <li key={`${e.kind}-${e.id}`} className="flex gap-3">
                      <div className="w-[62px] shrink-0 pt-3.5 text-right text-xs font-semibold text-ink-soft">{formatTime(e.start, tz)}</div>
                      <div
                        className={cn(
                          "relative flex min-w-0 flex-1 items-center gap-3 overflow-hidden rounded-2xl border border-line/70 bg-card p-3.5 pl-4 shadow-card",
                          done && "opacity-70",
                        )}
                      >
                        <span className={cn("absolute inset-y-0 left-0 w-1", tone.bar)} aria-hidden />
                        {e.kind === "plan" ? <PlanCheck id={e.id} status={e.status} /> : (
                          <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full", tone.bg, tone.text)}>
                            <Video className="h-3.5 w-3.5" />
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          {e.kind === "class" ? (
                            <Link href={`/student/live-classes/${e.id}`} className="block truncate text-sm font-semibold text-ink hover:text-primary">
                              {e.title}
                            </Link>
                          ) : (
                            <p className={cn("truncate text-sm font-semibold text-ink", e.status === "completed" && "line-through decoration-muted")}>
                              {e.title}
                            </p>
                          )}
                          <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted">
                            <Clock3 className="h-3 w-3 shrink-0" />
                            {formatTime(e.start, tz)} – {formatTime(e.end, tz)}
                            {e.subtitle ? <span className="truncate"> · {e.subtitle}</span> : null}
                          </p>
                        </div>
                        {e.kind === "class" ? (
                          e.state === "live" ? (
                            <StatusDot tone="green" pulse>Live</StatusDot>
                          ) : e.state === "scheduled" ? (
                            <span className="text-[11px] font-semibold text-info">Class</span>
                          ) : (
                            <span className="text-[11px] font-semibold text-muted">Done</span>
                          )
                        ) : (
                          <>
                            {e.status === "skipped" ? <span className="text-[11px] font-semibold text-warning-600">Skipped</span> : null}
                            <PlanMenu id={e.id} status={e.status} />
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>
        <div className="space-y-5">
          <StudyGoalsCard goals={goals} timeZone={tz} />
          <Card className="hidden p-5 lg:block">
            <p className="text-sm font-semibold text-ink">Planning tip</p>
            <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
              Short, focused sessions right after a live class help you remember more. Tick sessions off to grow your study streak.
            </p>
          </Card>
        </div>
      </div>
      <Fab href={`/student/planner/new?date=${selected}`} label="Add study plan" />
    </>
  );
}
