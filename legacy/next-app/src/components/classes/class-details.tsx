import { CalendarDays, Clock, ExternalLink, Video } from "lucide-react";
import { CourseIcon } from "@/components/icons";
import { Avatar } from "@/components/ui/avatar";
import { StatusDot } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { IconBox } from "@/components/ui/icon-box";
import { classState } from "@/lib/data/classes";
import type { ScheduleItem } from "@/lib/data/common";
import { formatDate, formatTime } from "@/lib/dates";
import { buttonClasses } from "@/components/ui/button";
import { shortTeacherName } from "@/lib/utils";

/** Live class summary card + join button + recording player. */
export function ClassDetails({
  item,
  timeZone,
  recordingSrc,
  actions,
  aside,
}: {
  item: ScheduleItem;
  timeZone: string;
  recordingSrc: string | null;
  actions?: React.ReactNode;
  aside?: React.ReactNode;
}) {
  const state = classState(item);
  const startsIn = new Date(item.start_time).getTime() - Date.now();
  const canJoin = Boolean(item.meeting_url) && (state === "live" || (state === "scheduled" && startsIn <= 15 * 60_000));

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="space-y-5 lg:col-span-2">
        {recordingSrc ? (
          <video src={recordingSrc} controls playsInline preload="metadata" className="aspect-video w-full rounded-card bg-ink" />
        ) : null}
        <Card className="p-5 sm:p-6">
          <div className="flex items-start gap-4">
            <IconBox tone={item.course?.color ?? "purple"} size="lg">
              <CourseIcon icon={item.course?.icon} />
            </IconBox>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-muted">{item.course?.title}</p>
              <h2 className="text-lg font-semibold text-ink">{item.title}</h2>
              <div className="mt-2">
                {state === "live" ? (
                  <StatusDot tone="red" pulse>
                    Live now
                  </StatusDot>
                ) : state === "cancelled" ? (
                  <StatusDot tone="gray">Cancelled</StatusDot>
                ) : state === "completed" ? (
                  <StatusDot tone="gray">Completed</StatusDot>
                ) : (
                  <StatusDot tone="green">Live Class · Scheduled</StatusDot>
                )}
              </div>
            </div>
          </div>
          {item.description ? <p className="mt-4 text-sm leading-relaxed text-ink-soft">{item.description}</p> : null}
          <dl className="mt-5 grid gap-3 sm:grid-cols-2">
            <div className="flex items-center gap-3 rounded-xl bg-background p-3">
              <CalendarDays className="h-5 w-5 text-primary" />
              <div>
                <dt className="text-xs text-muted">Date</dt>
                <dd className="text-sm font-semibold text-ink">{formatDate(item.start_time, timeZone)}</dd>
              </div>
            </div>
            <div className="flex items-center gap-3 rounded-xl bg-background p-3">
              <Clock className="h-5 w-5 text-primary" />
              <div>
                <dt className="text-xs text-muted">Time</dt>
                <dd className="text-sm font-semibold text-ink">
                  {formatTime(item.start_time, timeZone)} – {formatTime(item.end_time, timeZone)}
                </dd>
              </div>
            </div>
          </dl>
          <div className="mt-5 flex flex-wrap gap-3">
            {item.meeting_url && state !== "completed" && state !== "cancelled" ? (
              canJoin ? (
                <a href={item.meeting_url} target="_blank" rel="noreferrer" className={buttonClasses()}>
                  <Video className="h-4 w-4" /> Join class <ExternalLink className="h-3.5 w-3.5" />
                </a>
              ) : (
                <span className={buttonClasses({ variant: "secondary", className: "cursor-default" })}>
                  <Video className="h-4 w-4" /> Join opens 15 min before start
                </span>
              )
            ) : null}
            {actions}
          </div>
        </Card>
      </div>
      <div className="space-y-5">
        <Card className="h-fit p-5">
          <p className="text-xs font-medium text-muted">Instructor</p>
          {item.teacher ? (
            <div className="mt-3 flex items-center gap-3">
              <Avatar name={item.teacher.full_name} src={item.teacher.avatar_url} size={44} />
              <div>
                <p className="text-sm font-semibold text-ink">{shortTeacherName(item.teacher.full_name)}</p>
                <p className="text-xs text-muted">{item.course?.title}</p>
              </div>
            </div>
          ) : (
            <p className="mt-2 text-sm text-muted">Not assigned</p>
          )}
        </Card>
        {aside}
      </div>
    </div>
  );
}
