import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CalendarClock, CheckCircle2, Pencil } from "lucide-react";
import { RingProgress } from "@/components/charts/arc-gauge";
import { GoalManageButtons } from "@/components/goals/goal-manage-buttons";
import { GoalProgressForm } from "@/components/goals/goal-progress-form";
import { PageHeader } from "@/components/layout/page-header";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { requireRole } from "@/lib/auth";
import { daysUntil, formatDate, formatDateTime } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import type { StudyGoal } from "@/lib/types";
import { percent, pluralize } from "@/lib/utils";

export const metadata: Metadata = { title: "Goal" };

export default async function GoalDetail({ params }: { params: Promise<{ goalId: string }> }) {
  const user = await requireRole("student");
  const { goalId } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("study_goals").select("*").eq("id", goalId).eq("student_id", user.id).maybeSingle();
  const goal = data as StudyGoal | null;
  if (!goal) notFound();
  const current = Number(goal.current_value);
  const target = Number(goal.target_value);
  const value = percent(current, target);
  const left = daysUntil(`${goal.target_date}T23:59:59`, user.timeZone);
  const done = goal.status === "completed";

  return (
    <>
      <PageHeader
        title={goal.title}
        backHref="/student/planner/goals"
        action={
          <ButtonLink href={`/student/planner/goals/${goal.id}/edit`} variant="outline" size="sm">
            <Pencil className="h-4 w-4" /> Edit
          </ButtonLink>
        }
      />
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="p-6 text-center">
          <RingProgress
            value={value}
            color={done ? "#65C69A" : "#6C5CE7"}
            trackColor={done ? "#EAF7F1" : "#F0EEFF"}
            className="mx-auto h-44 w-44"
            label="Goal progress"
          >
            <span className="text-[32px] font-bold leading-none text-ink">{value}%</span>
            <span className="mt-1 text-xs text-muted">
              {current} / {target} {goal.unit}
            </span>
          </RingProgress>
          <div className="mt-5 space-y-2 text-sm">
            <p className="flex items-center justify-center gap-2 text-ink-soft">
              <CalendarClock className="h-4 w-4 text-muted" /> Target: {formatDate(`${goal.target_date}T12:00:00Z`, "UTC")}
            </p>
            {done && goal.completed_at ? (
              <p className="flex items-center justify-center gap-2 font-medium text-success-600">
                <CheckCircle2 className="h-4 w-4" /> Completed {formatDateTime(goal.completed_at, user.timeZone)}
              </p>
            ) : goal.status === "active" ? (
              <p className={left < 0 ? "font-medium text-danger" : "text-muted"}>
                {left < 0 ? `${pluralize(-left, "day")} overdue` : left === 0 ? "Due today" : `${pluralize(left, "day")} left`}
              </p>
            ) : (
              <p className="text-muted">This goal is archived.</p>
            )}
          </div>
        </Card>
        <div className="space-y-5 lg:col-span-2">
          {goal.status === "active" ? (
            <Card className="p-5 sm:p-6">
              <h2 className="mb-4 text-base font-semibold text-ink">Update progress</h2>
              <GoalProgressForm id={goal.id} current={current} target={target} unit={goal.unit} />
            </Card>
          ) : null}
          <Card className="p-5 sm:p-6">
            <h2 className="mb-1 text-base font-semibold text-ink">Manage goal</h2>
            <p className="mb-4 text-sm text-muted">Archived goals don&apos;t count towards your goal completion.</p>
            <GoalManageButtons id={goal.id} status={goal.status} />
          </Card>
        </div>
      </div>
    </>
  );
}
