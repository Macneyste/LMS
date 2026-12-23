import { Link } from "react-router";
import { CalendarClock } from "lucide-react";
import type { TeacherDashboard } from "@learnova/shared-types";
import { Card, CardHeader, ViewAllLink } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDate } from "@/lib/dates";
import { cn, priorityStyle } from "@/lib/utils";

export function DeadlinesCard({
  items,
  basePath,
  timeZone,
  className,
}: {
  items: TeacherDashboard["deadlines"];
  basePath: string;
  timeZone: string;
  className?: string;
}) {
  return (
    <Card className={cn("flex flex-col p-5", className)}>
      <CardHeader title="Upcoming Deadlines" icon={<CalendarClock />} action={<ViewAllLink href={`${basePath}/assignments`} />} />
      {items.length === 0 ? (
        <EmptyState icon={<CalendarClock />} title="No deadlines this week" />
      ) : (
        <ul className="mt-3 flex-1 divide-y divide-line/70">
          {items.slice(0, 5).map((a) => {
            const p = priorityStyle(a.priority);
            return (
              <li key={a.id}>
                <Link to={`${basePath}/assignments/${a.id}`} className="flex items-center gap-3 py-2.5 hover:opacity-80">
                  <span className={cn("h-9 w-1 shrink-0 rounded-full", p.bar)} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">{a.title}</p>
                    <p className="truncate text-xs text-muted">
                      {a.course.code} · Due {formatDate(a.dueDate, timeZone)}
                    </p>
                  </div>
                  <span className="shrink-0 text-[11px] font-medium text-ink-soft">{a.submitted} submitted</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
