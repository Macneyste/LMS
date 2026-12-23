import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarCheck2, ChevronRight, Users } from "lucide-react";
import { RingProgress } from "@/components/charts/arc-gauge";
import { CourseIcon } from "@/components/icons";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { IconBox } from "@/components/ui/icon-box";
import { ProgressBar } from "@/components/ui/progress-bar";
import { requireRole } from "@/lib/auth";
import { getAttendanceSummary, getClassById } from "@/lib/data/common";
import { getManagedCourses } from "@/lib/data/staff";
import { formatDate, formatTime } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import type { AttendanceStatus } from "@/lib/types";
import { cn, percent } from "@/lib/utils";
import { AttendanceRoster } from "./attendance-roster";

type StaffRole = "teacher" | "admin";

export async function StaffAttendancePage({ role, course }: { role: StaffRole; course?: string }) {
  const user = await requireRole(role);
  const tz = user.timeZone;
  const supabase = await createClient();
  const courses = await getManagedCourses(supabase, role === "teacher" ? { teacherId: user.id } : {});
  const selected = courses.some((c) => c.id === course) ? course : undefined;
  const scope = selected ? [selected] : courses.map((c) => c.id);
  const now = new Date();
  const [summary, { data: classes }, ...perCourse] = await Promise.all([
    getAttendanceSummary(supabase, { fromDays: 30, courseId: selected, timeZone: tz }),
    supabase
      .from("live_classes")
      .select("id, title, start_time, end_time, status, course:courses(title, code, color, icon), attendance(count)")
      .in("course_id", scope.length ? scope : ["00000000-0000-0000-0000-000000000000"])
      .neq("status", "cancelled")
      .lte("start_time", new Date(now.getTime() + 12 * 3_600_000).toISOString())
      .order("start_time", { ascending: false })
      .limit(40),
    ...courses.map((c) => getAttendanceSummary(supabase, { fromDays: 30, courseId: c.id, timeZone: tz })),
  ]);
  type Row = { id: string; title: string; start_time: string; status: string; course: { title: string; code: string; color: string; icon: string } | null; attendance: { count: number }[] };
  const rows = (classes ?? []) as unknown as Row[];
  const base = `/${role}/attendance`;

  return (
    <>
      <PageHeader title="Attendance" subtitle="Take attendance and track participation" backHref={`/${role}/dashboard`} />
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5">
          <Card className="p-5 text-center">
            <RingProgress value={summary.rate} className="mx-auto h-40 w-40" label="Attendance rate">
              <span className="text-3xl font-bold text-ink">{summary.rate}%</span>
              <span className="text-xs text-muted">Last 30 days</span>
            </RingProgress>
            <div className="mt-5 grid grid-cols-3 divide-x divide-line rounded-2xl bg-background py-3">
              <div>
                <p className="text-lg font-bold text-success-600">{summary.present + summary.late}</p>
                <p className="text-[11px] text-muted">Present</p>
              </div>
              <div>
                <p className="text-lg font-bold text-danger">{summary.absent}</p>
                <p className="text-[11px] text-muted">Absent</p>
              </div>
              <div>
                <p className="text-lg font-bold text-ink">{summary.total}</p>
                <p className="text-[11px] text-muted">Records</p>
              </div>
            </div>
          </Card>
          <Card className="p-5">
            <CardHeader title="By Course" />
            <ul className="mt-4 space-y-3.5">
              {courses.map((c, i) => {
                const s = perCourse[i];
                return (
                  <li key={c.id}>
                    <Link href={`${base}?course=${c.id}`} scroll={false} className={cn("block rounded-lg", selected === c.id && "ring-2 ring-primary/30 ring-offset-4")}>
                      <div className="mb-1.5 flex justify-between text-[13px]">
                        <span className="font-medium text-ink">{c.title}</span>
                        <span className="font-semibold text-ink">{s.total ? `${s.rate}%` : "—"}</span>
                      </div>
                      <ProgressBar value={s.rate} barClassName="bg-success" className="bg-success-light" label={`${c.title} attendance`} />
                    </Link>
                  </li>
                );
              })}
            </ul>
            {selected ? (
              <Link href={base} className="mt-4 inline-block text-[13px] font-semibold text-primary hover:underline">
                Show all courses
              </Link>
            ) : null}
          </Card>
        </div>
        <section className="lg:col-span-2">
          <h2 className="mb-3 text-base font-semibold text-ink">Classes</h2>
          {rows.length === 0 ? (
            <EmptyState icon={<CalendarCheck2 />} title="No classes yet" description="Classes appear here once they start." />
          ) : (
            <ul className="space-y-3">
              {rows.map((r) => {
                const marked = r.attendance[0]?.count ?? 0;
                return (
                  <li key={r.id}>
                    <Link href={`${base}/${r.id}`} className="flex items-center gap-3.5 rounded-2xl border border-line/70 bg-card p-3.5 shadow-card hover:border-primary/30">
                      <IconBox tone={r.course?.color ?? "purple"}>
                        <CourseIcon icon={r.course?.icon} />
                      </IconBox>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink">{r.title}</p>
                        <p className="text-xs text-muted">
                          {r.course?.code} · {formatDate(r.start_time, tz)} · {formatTime(r.start_time, tz)}
                        </p>
                      </div>
                      <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-semibold", marked ? "bg-success-light text-success-600" : "bg-warning-light text-warning-600")}>
                        {marked ? `${marked} marked` : "Not taken"}
                      </span>
                      <ChevronRight className="h-4 w-4 text-muted" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

export async function TakeAttendancePage({ role, classId }: { role: StaffRole; classId: string }) {
  const user = await requireRole(role);
  if (!/^[0-9a-f-]{36}$/i.test(classId)) notFound();
  const supabase = await createClient();
  const item = await getClassById(supabase, classId);
  if (!item) notFound();
  const { data: allowed } = await supabase.rpc("can_manage_course", { p_course: item.course_id });
  if (!allowed) notFound();
  const [{ data: enrolled }, { data: records }] = await Promise.all([
    supabase
      .from("enrollments")
      .select("student:profiles!enrollments_student_id_fkey(id, full_name, avatar_url)")
      .eq("course_id", item.course_id)
      .in("status", ["active", "completed"]),
    supabase.from("attendance").select("student_id, status").eq("class_id", classId),
  ]);
  const marks = new Map(((records ?? []) as { student_id: string; status: AttendanceStatus }[]).map((r) => [r.student_id, r.status]));
  const students = ((enrolled ?? []) as unknown as { student: { id: string; full_name: string; avatar_url: string | null } | null }[])
    .map((e) => e.student)
    .filter((s): s is NonNullable<typeof s> => Boolean(s))
    .sort((a, b) => a.full_name.localeCompare(b.full_name))
    .map((s) => ({ ...s, status: marks.get(s.id) ?? null }));
  const present = students.filter((s) => s.status === "present" || s.status === "late").length;
  const tz = user.timeZone;
  return (
    <>
      <PageHeader title="Take Attendance" subtitle={`${item.course?.title} · ${item.title}`} backHref={`/${role}/attendance`} />
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {students.length ? (
            <AttendanceRoster classId={classId} students={students} />
          ) : (
            <EmptyState icon={<Users />} title="No students enrolled in this course" />
          )}
        </div>
        <Card className="h-fit p-5">
          <p className="text-sm font-semibold text-ink">{item.title}</p>
          <p className="mt-1 text-xs text-muted">
            {formatDate(item.start_time, tz)} · {formatTime(item.start_time, tz)} – {formatTime(item.end_time, tz)}
          </p>
          <div className="mt-4 rounded-xl bg-background p-3 text-sm">
            <p className="text-ink-soft">
              Recorded: <b className="text-ink">{marks.size}</b> of {students.length}
            </p>
            <p className="mt-1 text-ink-soft">
              Present: <b className="text-ink">{present}</b> ({percent(present, marks.size)}%)
            </p>
          </div>
          <Link href={`/${role}/live-classes/${item.id}`} className="mt-4 inline-block text-[13px] font-semibold text-primary hover:underline">
            View class
          </Link>
        </Card>
      </div>
    </>
  );
}
