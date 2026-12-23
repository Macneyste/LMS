import Link from "next/link";
import { PlayCircle, Video } from "lucide-react";
import { CourseIcon } from "@/components/icons";
import { StatusDot } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { IconBox } from "@/components/ui/icon-box";
import { classState } from "@/lib/data/classes";
import type { ScheduleItem } from "@/lib/data/common";
import { formatShortDate, formatTime } from "@/lib/dates";
import { shortTeacherName } from "@/lib/utils";

export function ClassList({
  items,
  timeZone,
  hrefFor,
  emptyTitle = "No classes",
  showRecording,
}: {
  items: ScheduleItem[];
  timeZone: string;
  hrefFor: (item: ScheduleItem) => string;
  emptyTitle?: string;
  showRecording?: boolean;
}) {
  if (items.length === 0) {
    return <EmptyState icon={<Video />} title={emptyTitle} className="rounded-card border border-line/70 bg-card" />;
  }
  return (
    <ul className="space-y-3">
      {items.map((item) => {
        const state = classState(item);
        return (
          <li key={item.id}>
            <Link
              href={hrefFor(item)}
              className="flex items-center gap-4 rounded-card border border-line/70 bg-card p-4 shadow-card transition-shadow hover:shadow-pop"
            >
              <IconBox tone={item.course?.color ?? "purple"}>
                <CourseIcon icon={item.course?.icon} />
              </IconBox>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-ink">{item.course?.title ?? item.title}</p>
                <p className="truncate text-xs text-muted">
                  {item.title} · {shortTeacherName(item.teacher?.full_name)}
                </p>
                <p className="mt-1 text-xs font-medium text-ink-soft">
                  {formatShortDate(item.start_time, timeZone)} · {formatTime(item.start_time, timeZone)} –{" "}
                  {formatTime(item.end_time, timeZone)}
                </p>
              </div>
              {showRecording && item.recording_url ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
                  <PlayCircle className="h-4 w-4" /> Watch
                </span>
              ) : state === "live" ? (
                <StatusDot tone="red" pulse>
                  Live Now
                </StatusDot>
              ) : state === "cancelled" ? (
                <StatusDot tone="gray">Cancelled</StatusDot>
              ) : state === "completed" ? (
                <StatusDot tone="gray">Completed</StatusDot>
              ) : (
                <StatusDot tone="green">Live Class</StatusDot>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
