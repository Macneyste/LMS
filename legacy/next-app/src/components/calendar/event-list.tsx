import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { CourseIcon } from "@/components/icons";
import { StatusDot } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { IconBox } from "@/components/ui/icon-box";
import type { CalendarEvent } from "@/lib/data/calendar";
import { formatShortDate, formatTime } from "@/lib/dates";

export function EventList({
  events,
  timeZone,
  showDate,
  emptyTitle = "Nothing scheduled",
}: {
  events: CalendarEvent[];
  timeZone: string;
  showDate?: boolean;
  emptyTitle?: string;
}) {
  if (events.length === 0) return <EmptyState icon={<CalendarDays />} title={emptyTitle} />;
  return (
    <ul className="space-y-3">
      {events.map((e) => (
        <li key={`${e.kind}-${e.id}`}>
          <Link
            href={e.href}
            className="flex items-center gap-3.5 rounded-2xl border border-line/70 bg-card p-3.5 shadow-card transition-colors hover:border-line-strong"
          >
            <IconBox tone={e.color}>
              <CourseIcon icon={e.icon} />
            </IconBox>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink">{e.title}</p>
              <p className="truncate text-xs text-muted">
                {showDate ? `${formatShortDate(e.start, timeZone)} · ` : ""}
                {formatTime(e.start, timeZone)}
                {e.end ? ` – ${formatTime(e.end, timeZone)}` : ""}
                {e.kind === "assignment" ? ` · ${e.subtitle}` : ""}
              </p>
            </div>
            {e.live ? <StatusDot tone="green">Live</StatusDot> : null}
            {e.kind === "assignment" ? <StatusDot tone="orange">Due</StatusDot> : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}
