import type { Metadata } from "next";
import Link from "next/link";
import { Target } from "lucide-react";
import { RingProgress } from "@/components/charts/arc-gauge";
import { Fab } from "@/components/layout/fab";
import { PageHeader } from "@/components/layout/page-header";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ProgressBar } from "@/components/ui/progress-bar";
import { TabLinks } from "@/components/ui/tabs";
import { requireRole } from "@/lib/auth";
import { daysUntil, formatDate } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import type { GoalStatus, StudyGoal } from "@/lib/types";
import { cn, percent } from "@/lib/utils";

export const metadata: Metadata = { title: "Study Goals" };

const tabs: { key: GoalStatus; label: string }[] = [
  { key: "active", label: "Active" },
  { key: "completed", label: "Completed" },
  { key: "archived", label: "Archived" },
];

export default async function GoalsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requireRole("student");
  const raw = (await searchParams).tab;
  const tab: GoalStatus = tabs.some((t) => t.key === raw) ? (raw as GoalStatus) : "active";
  const supabase = await createClient();
  const { data } = await supabase.from("study_goals").select("*").eq("student_id", user.id).order("target_date");
  const goals = (data ?? []) as StudyGoal[];
  const counts = Object.fromEntries(tabs.map((t) => [t.key, goals.filter((g) => g.status === t.key).length])) as Record<GoalStatus, number>;
  const tracked = counts.active + counts.completed;
  const completion = percent(counts.completed, tracked);
  const list = goals.filter((g) => g.status === tab);
  if (tab === "completed") list.sort((a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? ""));

  return (
    <>
      <PageHeader
        title="Study Goals"
        subtitle="Set targets and track your progress"
        backHref="/student/planner"
        action={
          <ButtonLink href="/student/planner/goals/new" size="sm">
            New goal
          </ButtonLink>
        }
      />
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="flex items-center gap-5 p-5 lg:flex-col lg:items-stretch lg:text-center">
          <RingProgress value={completion} color="#6C5CE7" trackColor="#F0EEFF" className="h-28 w-28 shrink-0 lg:mx-auto lg:h-40 lg:w-40" label="Goal completion">
            <span className="text-2xl font-bold text-ink lg:text-3xl">{completion}%</span>
          </RingProgress>
          <div>
            <p className="text-base font-semibold text-ink">Goal completion</p>
            <p className="mt-1 text-sm text-muted">
              {counts.completed} of {tracked} goals completed
            </p>
          </div>
        </Card>
        <section className="lg:col-span-2">
          <TabLinks
            full
            className="mb-4"
            tabs={tabs.map((t) => ({ label: t.label, href: `/student/planner/goals?tab=${t.key}`, active: t.key === tab, count: counts[t.key] }))}
          />
          {list.length === 0 ? (
            <EmptyState
              icon={<Target />}
              title={tab === "active" ? "No active goals" : tab === "completed" ? "No completed goals yet" : "No archived goals"}
              action={
                tab === "active" ? (
                  <ButtonLink href="/student/planner/goals/new" size="sm">
                    Create a goal
                  </ButtonLink>
                ) : undefined
              }
            />
          ) : (
            <ul className="space-y-3">
              {list.map((g) => {
                const value = percent(Number(g.current_value), Number(g.target_value));
                const left = daysUntil(`${g.target_date}T23:59:59`, user.timeZone);
                return (
                  <li key={g.id}>
                    <Link href={`/student/planner/goals/${g.id}`} className="group block rounded-2xl border border-line/70 bg-card p-4 shadow-card hover:border-primary/30">
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-sm font-semibold text-ink group-hover:text-primary">{g.title}</p>
                        <span className={cn("text-sm font-semibold", g.status === "completed" ? "text-success-600" : "text-primary")}>{value}%</span>
                      </div>
                      <ProgressBar value={value} className="mt-2.5" barClassName={g.status === "completed" ? "bg-success" : undefined} label={g.title} />
                      <div className="mt-2 flex justify-between text-xs text-muted">
                        <span>
                          {Number(g.current_value)} / {Number(g.target_value)} {g.unit}
                        </span>
                        <span>
                          {g.status === "active" && left < 0 ? (
                            <span className="font-medium text-danger">Overdue</span>
                          ) : (
                            `Target: ${formatDate(`${g.target_date}T12:00:00Z`, "UTC")}`
                          )}
                        </span>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
      <Fab href="/student/planner/goals/new" label="New goal" />
    </>
  );
}
