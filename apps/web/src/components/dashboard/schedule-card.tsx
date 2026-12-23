import { Link } from "react-router";
import { CalendarDays } from "lucide-react";
import { Card, CardHeader, ViewAllLink } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusDot } from "@/components/ui/badge";
import { formatTime } from "@/lib/dates";
import type { CourseRef, LiveClassStatus } from "@learnova/shared-types";
import { useNow } from "@/lib/use-now";
import { cn, shortTeacherName } from "@/lib/utils";

export interface ScheduleItem {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
  status: LiveClassStatus;
  course: CourseRef | null;
  teacherName?: string | null;
}

/** Today's Schedule — vertical timeline with purple dots and live indicators. */
export function ScheduleCard({
  items,
  timeZone,
  viewAllHref,
  itemHref,
  title = "Today's Schedule",
  className,
}: {
  items: ScheduleItem[];
  timeZone: string;
  viewAllHref: string;
  itemHref: (item: ScheduleItem) => string;
  title?: string;
  className?: string;
}) {
  const now = useNow();
  return (
    <Card className={cn("flex flex-col p-5", className)}>
      <CardHeader title={title} icon={<CalendarDays />} action={<ViewAllLink href={viewAllHref} />} />
      {items.length === 0 ? (
        <EmptyState icon={<CalendarDays />} title="No classes today" description="Enjoy the free time or plan a study session." />
      ) : (
        <ol className="mt-4 flex-1">
          {items.map((item, index) => {
            const start = new Date(item.startTime).getTime();
            const end = new Date(item.endTime).getTime();
            const isLive = item.status === "LIVE" || (item.status === "SCHEDULED" && now >= start && now < end);
            const isPast = item.status === "COMPLETED" || now >= end;
            return (
              <li key={item.id} className="relative flex gap-4">
                <div className="relative flex w-3 justify-center">
                  <span
                    className={cn(
                      "relative z-10 mt-[22px] h-2.5 w-2.5 rounded-full ring-4 ring-primary-light",
                      isPast ? "bg-primary-soft" : "bg-primary",
                    )}
                  />
                  {index < items.length - 1 ? (
                    <span className="absolute bottom-[-22px] top-[30px] w-px bg-primary-light" aria-hidden />
                  ) : null}
                </div>
                <Link
                  to={itemHref(item)}
                  className={cn(
                    "flex min-w-0 flex-1 items-center justify-between gap-3 rounded-xl py-3.5 pr-1 transition-colors hover:bg-primary-50/60",
                    index < items.length - 1 && "border-b border-line",
                  )}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-muted">
                      {formatTime(item.startTime, timeZone)} – {formatTime(item.endTime, timeZone)}
                    </p>
                    <p className="mt-1 truncate text-sm font-semibold text-ink">{item.course?.title ?? item.title}</p>
                    <p className="truncate text-xs text-muted">{shortTeacherName(item.teacherName) || item.title}</p>
                  </div>
                  <StatusDot tone={item.status === "CANCELLED" ? "red" : "green"} pulse={isLive} className="shrink-0">
                    {item.status === "CANCELLED" ? "Cancelled" : isLive ? "Live Now" : "Live Class"}
                  </StatusDot>
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}
