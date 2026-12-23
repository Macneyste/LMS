import Link from "next/link";
import { Target } from "lucide-react";
import { Card, CardHeader, ViewAllLink } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ProgressBar } from "@/components/ui/progress-bar";
import { formatDate } from "@/lib/dates";
import type { StudyGoal } from "@/lib/types";
import { cn, percent } from "@/lib/utils";

export function StudyGoalsCard({
  goals,
  timeZone,
  className,
}: {
  goals: StudyGoal[];
  timeZone: string;
  className?: string;
}) {
  return (
    <Card className={cn("flex flex-col p-5", className)}>
      <CardHeader title="Study Goals" action={<ViewAllLink href="/student/planner/goals" />} />
      {goals.length === 0 ? (
        <EmptyState
          icon={<Target />}
          title="No active goals"
          description="Set a goal to stay on track."
          action={
            <Link href="/student/planner/goals/new" className="text-[13px] font-semibold text-primary hover:underline">
              Create a goal
            </Link>
          }
        />
      ) : (
        <ul className="mt-4 flex flex-1 flex-col justify-around gap-5">
          {goals.map((goal) => {
            const value = percent(Number(goal.current_value), Number(goal.target_value));
            return (
              <li key={goal.id}>
                <Link href={`/student/planner/goals/${goal.id}`} className="group block">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-semibold text-ink group-hover:text-primary">{goal.title}</p>
                    <span className="text-sm font-semibold text-primary">{value}%</span>
                  </div>
                  <ProgressBar value={value} className="mt-2.5" label={goal.title} />
                  <p className="mt-2 text-xs text-muted">Target: {formatDate(`${goal.target_date}T12:00:00Z`, timeZone)}</p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
