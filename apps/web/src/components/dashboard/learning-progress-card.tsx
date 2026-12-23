import { Link } from "react-router";
import { ArcGauge } from "@/components/charts/arc-gauge";
import { Card, CardHeader } from "@/components/ui/card";
import { snapshotPeriods, type SnapshotPeriod } from "@/lib/types";
import { cn } from "@/lib/utils";
import { PeriodSelect } from "./period-select";

/** Partially open purple→blue gauge with Completed / In Progress / Not Started legend. */
export function LearningProgressCard({
  snapshot,
  period,
  title = "Learning Progress",
  href,
  className,
}: {
  snapshot: { completed: number; inProgress: number; notStarted: number; total: number };
  /** Shown only when the page can actually load a past snapshot. */
  period?: SnapshotPeriod;
  title?: string;
  href?: string;
  className?: string;
}) {
  const legend = [
    { label: "Completed", value: snapshot.completed, dot: "bg-primary" },
    { label: "In Progress", value: snapshot.inProgress, dot: "bg-info" },
    { label: "Not Started", value: snapshot.notStarted, dot: "bg-primary-light ring-1 ring-inset ring-line-strong" },
  ];
  const gauge = (
    <ArcGauge id="learning-progress" value={snapshot.completed} className="mx-auto aspect-square w-[180px]" label="Overall progress">
      <span className="text-[32px] font-bold leading-none tracking-tight text-ink">{snapshot.completed}%</span>
      <span className="mt-1.5 text-xs font-medium text-muted">Overall Progress</span>
    </ArcGauge>
  );
  return (
    <Card className={cn("flex flex-col p-5", className)}>
      <CardHeader
        title={title}
        action={period ? <PeriodSelect param="progress" value={period} options={snapshotPeriods} /> : undefined}
      />
      <div className="mt-4 flex flex-1 flex-col justify-center">
        {href ? (
          <Link to={href} aria-label="Open progress details" className="rounded-2xl">
            {gauge}
          </Link>
        ) : (
          gauge
        )}
        <ul className="mt-2 space-y-2.5">
          {legend.map((item) => (
            <li key={item.label} className="flex items-center justify-between text-[13px]">
              <span className="flex items-center gap-2.5 text-ink-soft">
                <span className={cn("h-2.5 w-2.5 rounded-full", item.dot)} />
                {item.label}
              </span>
              <span className="font-semibold text-ink">{item.value}%</span>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}
