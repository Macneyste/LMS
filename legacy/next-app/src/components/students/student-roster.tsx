import Link from "next/link";
import { Users } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { ProgressBar } from "@/components/ui/progress-bar";
import type { StudentOverviewRow } from "@/lib/data/staff";
import { relativeTime } from "@/lib/dates";
import { cn } from "@/lib/utils";

export interface RosterStudent {
  id: string;
  full_name: string;
  email: string;
  avatar_url: string | null;
  status?: string;
  codes: string[];
  overview?: StudentOverviewRow;
}

function tone(value: number | null | undefined, good: number, ok: number) {
  if (value == null) return "text-muted";
  return value >= good ? "text-success-600" : value >= ok ? "text-warning-600" : "text-danger";
}

export function StudentRoster({ students, hrefFor, empty = "No students found" }: { students: RosterStudent[]; hrefFor: (id: string) => string; empty?: string }) {
  if (!students.length) return <EmptyState icon={<Users />} title={empty} />;
  return (
    <div className="overflow-hidden rounded-card border border-line/70 bg-card shadow-card">
      <div className="hidden grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)_minmax(0,1.4fr)_90px_90px_110px] gap-4 border-b border-line bg-background/60 px-5 py-3 text-[11px] font-semibold uppercase tracking-wide text-muted lg:grid">
        <span>Student</span>
        <span>Courses</span>
        <span>Progress</span>
        <span className="text-right">Attendance</span>
        <span className="text-right">Avg grade</span>
        <span className="text-right">Last active</span>
      </div>
      <ul className="divide-y divide-line/70">
        {students.map((s) => {
          const o = s.overview;
          return (
            <li key={s.id}>
              <Link
                href={hrefFor(s.id)}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4 py-3.5 hover:bg-primary-50/50 sm:px-5 lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)_minmax(0,1.4fr)_90px_90px_110px]"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <Avatar name={s.full_name} src={s.avatar_url} size={38} />
                  <span className="min-w-0">
                    <span className="flex items-center gap-2 truncate text-sm font-semibold text-ink">
                      {s.full_name}
                      {s.status === "inactive" ? <span className="rounded-full bg-danger-light px-1.5 text-[10px] font-semibold text-danger">Inactive</span> : null}
                    </span>
                    <span className="block truncate text-xs text-muted">{s.email}</span>
                  </span>
                </span>
                <span className="truncate text-right text-xs text-ink-soft lg:text-left">{s.codes.join(", ") || "—"}</span>
                <span className="col-span-2 flex items-center gap-2 lg:col-span-1">
                  <ProgressBar value={o?.average_progress ?? 0} className="flex-1" label={`${s.full_name} progress`} />
                  <span className="w-9 text-right text-xs font-semibold text-primary">{o?.average_progress ?? 0}%</span>
                </span>
                <span className={cn("hidden text-right text-sm font-semibold lg:block", tone(o?.attendance_rate, 85, 70))}>
                  {o?.attendance_rate == null ? "—" : `${o.attendance_rate}%`}
                </span>
                <span className={cn("hidden text-right text-sm font-semibold lg:block", tone(o?.average_grade, 80, 60))}>
                  {o?.average_grade == null ? "—" : `${Math.round(o.average_grade)}%`}
                </span>
                <span className="hidden text-right text-xs text-muted lg:block">{o?.last_activity ? relativeTime(o.last_activity) : "—"}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
