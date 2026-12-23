import { Link } from "react-router";
import { Target } from "lucide-react";
import { Card, CardHeader, ViewAllLink } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ProgressBar } from "@/components/ui/progress-bar";
import { formatDate } from "@/lib/dates";
import type { StudyGoal } from "@learnova/shared-types";
import { cn } from "@/lib/utils";

export function StudyGoalsCard({
  goals,
  className,
}: {
  goals: StudyGoal[];
  timeZone?: string;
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
            <Link to="/student/planner/goals/new" className="text-[13px] font-semibold text-primary hover:underline">
              Create a goal
            </Link>
          }
        />
      ) : (
        <ul className="mt-4 flex flex-1 flex-col justify-around gap-5">
          {goals.map((goal) => {
            const value = goal.progress;
            return (
              <li key={goal.id}>
                <Link to={`/student/planner/goals/${goal.id}`} className="group block">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-semibold text-ink group-hover:text-primary">{goal.title}</p>
                    <span className="text-sm font-semibold text-primary">{value}%</span>
                  </div>
                  <ProgressBar value={value} className="mt-2.5" label={goal.title} />
                  {goal.targetDate ? <p className="mt-2 text-xs text-muted">Target: {formatDate(`${goal.targetDate.slice(0, 10)}T12:00:00Z`, "UTC")}</p> : null}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
