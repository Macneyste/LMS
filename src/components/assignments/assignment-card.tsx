import Link from "next/link";
import { CalendarClock } from "lucide-react";
import { CourseIcon } from "@/components/icons";
import { IconBox } from "@/components/ui/icon-box";
import { ProgressBar } from "@/components/ui/progress-bar";
import { daysUntil, formatDate } from "@/lib/dates";
import type { Priority } from "@/lib/types";
import { cn, priorityStyles } from "@/lib/utils";

export function AssignmentCard({
  href,
  title,
  courseTitle,
  courseIcon,
  courseColor,
  dueDate,
  priority,
  progress,
  timeZone,
  status,
  grade,
}: {
  href: string;
  title: string;
  courseTitle?: string;
  courseIcon?: string;
  courseColor?: string;
  dueDate: string;
  priority: Priority;
  progress?: number;
  timeZone: string;
  status?: string;
  grade?: { letter: string | null; marks: number; total: number } | null;
}) {
  const p = priorityStyles[priority];
  const days = daysUntil(dueDate, timeZone);
  const overdue = days < 0 && status === "pending";
  return (
    <Link
      href={href}
      className="block rounded-2xl border border-line/70 bg-card p-4 shadow-card transition-shadow hover:shadow-pop"
    >
      <div className="flex items-start gap-3.5">
        <IconBox tone={courseColor ?? "purple"}>
          <CourseIcon icon={courseIcon} />
        </IconBox>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="truncate text-sm font-semibold text-ink">{title}</p>
            {grade ? (
              <span className="shrink-0 rounded-lg bg-success-light px-2 py-0.5 text-xs font-bold text-success-600">
                {grade.letter}
              </span>
            ) : progress != null ? (
              <span className="shrink-0 text-[13px] font-semibold text-primary">{progress}%</span>
            ) : null}
          </div>
          {courseTitle ? <p className="truncate text-xs text-muted">{courseTitle}</p> : null}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className={cn("inline-flex items-center gap-1", overdue ? "font-semibold text-danger" : "text-muted")}>
              <CalendarClock className="h-3.5 w-3.5" />
              Due: {formatDate(dueDate, timeZone)}
              {overdue ? " · Overdue" : ""}
            </span>
            <span className={cn("font-semibold", p.text)}>{p.label}</span>
          </div>
          {grade ? (
            <p className="mt-2 text-xs text-muted">
              Score: <span className="font-semibold text-ink">{grade.marks}</span> / {grade.total}
            </p>
          ) : progress != null ? (
            <ProgressBar value={progress} size="xs" className="mt-2.5" barClassName={p.bar} />
          ) : null}
        </div>
      </div>
    </Link>
  );
}
