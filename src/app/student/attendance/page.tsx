import type { Metadata } from "next";
import { CalendarCheck2 } from "lucide-react";
import { RingProgress } from "@/components/charts/arc-gauge";
import { CourseIcon } from "@/components/icons";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { IconBox } from "@/components/ui/icon-box";
import { ProgressBar } from "@/components/ui/progress-bar";
import { requireRole } from "@/lib/auth";
import { getAttendanceSummary } from "@/lib/data/common";
import { formatDate, formatTime } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import type { AttendanceStatus } from "@/lib/types";
import { cn, percent } from "@/lib/utils";

export const metadata: Metadata = { title: "Attendance" };

const statusText: Record<AttendanceStatus, { label: string; className: string }> = {
  present: { label: "Present", className: "text-success-600" },
  absent: { label: "Absent", className: "text-danger" },
  late: { label: "Late", className: "text-warning-600" },
  excused: { label: "Excused", className: "text-info-600" },
};

type Row = {
  id: string;
  status: AttendanceStatus;
  attendance_date: string;
  course: { id: string; title: string; color: string; icon: string } | null;
  live_class: { start_time: string; end_time: string } | null;
};

export default async function StudentAttendance() {
  const user = await requireRole("student");
  const supabase = await createClient();
  const tz = user.timeZone;
  const [summary, { data }] = await Promise.all([
    getAttendanceSummary(supabase, { fromDays: 30, studentId: user.id, timeZone: tz }),
    supabase
      .from("attendance")
      .select("id, status, attendance_date, course:courses(id, title, color, icon), live_class:live_classes(start_time, end_time)")
      .eq("student_id", user.id)
      .order("attendance_date", { ascending: false })
      .limit(60),
  ]);
  const rows = (data ?? []) as unknown as Row[];

  const byCourse = new Map<string, { title: string; color: string; icon: string; attended: number; total: number }>();
  for (const r of rows) {
    if (!r.course) continue;
    const entry = byCourse.get(r.course.id) ?? { title: r.course.title, color: r.course.color, icon: r.course.icon, attended: 0, total: 0 };
    entry.total += 1;
    if (r.status === "present" || r.status === "late") entry.attended += 1;
    byCourse.set(r.course.id, entry);
  }

  const stats = [
    { label: "Present", value: summary.present + summary.late, className: "text-success-600" },
    { label: "Absent", value: summary.absent, className: "text-danger" },
    { label: "Total Classes", value: summary.total, className: "text-ink" },
  ];

  return (
    <>
      <PageHeader title="Attendance" subtitle="Your attendance over the last 30 days" backHref="/student/dashboard" />
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5">
          <Card className="p-6">
            <RingProgress value={summary.rate} className="mx-auto h-44 w-44" label="Attendance this month">
              <span className="text-[34px] font-bold leading-none text-ink">{summary.rate}%</span>
              <span className="mt-1.5 text-xs font-medium text-muted">This Month</span>
            </RingProgress>
            <div className="mt-6 grid grid-cols-3 divide-x divide-line rounded-2xl bg-background py-3 text-center">
              {stats.map((s) => (
                <div key={s.label}>
                  <p className={cn("text-xl font-bold", s.className)}>{s.value}</p>
                  <p className="mt-0.5 text-[11px] font-medium text-muted">{s.label}</p>
                </div>
              ))}
            </div>
          </Card>
          <Card className="hidden p-5 lg:block">
            <CardHeader title="By Course" />
            <ul className="mt-4 space-y-4">
              {[...byCourse.values()].map((c) => {
                const rate = percent(c.attended, c.total);
                return (
                  <li key={c.title}>
                    <div className="mb-1.5 flex justify-between text-[13px]">
                      <span className="font-medium text-ink">{c.title}</span>
                      <span className="font-semibold text-ink">{rate}%</span>
                    </div>
                    <ProgressBar value={rate} barClassName="bg-success" className="bg-success-light" />
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>

        <section className="lg:col-span-2">
          <h2 className="mb-3 text-base font-semibold text-ink">Recent Classes</h2>
          {rows.length === 0 ? (
            <EmptyState icon={<CalendarCheck2 />} title="No attendance recorded yet" />
          ) : (
            <ul className="space-y-3">
              {rows.slice(0, 20).map((r) => (
                <li key={r.id} className="flex items-center gap-3.5 rounded-2xl border border-line/70 bg-card p-3.5 shadow-card">
                  <IconBox tone={r.course?.color ?? "purple"}>
                    <CourseIcon icon={r.course?.icon} />
                  </IconBox>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">{r.course?.title}</p>
                    <p className="text-xs text-muted">
                      {formatDate(`${r.attendance_date}T12:00:00Z`, "UTC")}
                      {r.live_class ? ` · ${formatTime(r.live_class.start_time, tz)}` : ""}
                    </p>
                  </div>
                  <span className={cn("text-[13px] font-semibold", statusText[r.status].className)}>{statusText[r.status].label}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
