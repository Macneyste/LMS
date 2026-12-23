import type { ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Mail, MessageSquareText } from "lucide-react";
import { PerformanceChart } from "@/components/charts/performance-chart";
import { CourseIcon } from "@/components/icons";
import { PageHeader } from "@/components/layout/page-header";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { IconBox } from "@/components/ui/icon-box";
import { ProgressBar } from "@/components/ui/progress-bar";
import { requireRole } from "@/lib/auth";
import { getCourseProgress, getPerformanceSeries } from "@/lib/data/common";
import { getGradeSummary } from "@/lib/data/grades";
import { getStudentOverview } from "@/lib/data/staff";
import { formatDate, formatDateTime } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import type { AttendanceStatus, SubmissionStatus } from "@/lib/types";
import { cn, toneOf } from "@/lib/utils";

const attendanceText: Record<AttendanceStatus, string> = {
  present: "text-success-600",
  late: "text-warning-600",
  absent: "text-danger",
  excused: "text-info",
};

export async function StudentDetailPage({
  role,
  studentId,
  actions,
  aside,
}: {
  role: "teacher" | "admin";
  studentId: string;
  actions?: ReactNode;
  aside?: ReactNode;
}) {
  const user = await requireRole(role);
  if (!/^[0-9a-f-]{36}$/i.test(studentId)) notFound();
  const supabase = await createClient();
  const tz = user.timeZone;
  const { data: profile } = await supabase.from("profiles").select("id, full_name, email, avatar_url, role, status, created_at").eq("id", studentId).eq("role", "student").maybeSingle();
  if (!profile) notFound();

  const [progress, grades, overview, performance, { data: subs }, { data: attendance }] = await Promise.all([
    getCourseProgress(supabase, { studentId }),
    getGradeSummary(supabase, { studentId }),
    getStudentOverview(supabase),
    getPerformanceSeries(supabase, "quarter", tz, { studentId }),
    supabase
      .from("submissions")
      .select("id, status, submitted_at, assignment:assignments(id, title, total_marks, course:courses(code)), grade:grades(marks, grade)")
      .eq("student_id", studentId)
      .neq("status", "in_progress")
      .order("submitted_at", { ascending: false })
      .limit(8),
    supabase
      .from("attendance")
      .select("id, status, attendance_date, course:courses(code)")
      .eq("student_id", studentId)
      .order("attendance_date", { ascending: false })
      .limit(8),
  ]);
  if (role === "teacher" && progress.length === 0) notFound();
  const courseIds = progress.map((p) => p.course_id);
  const { data: courseRows } = courseIds.length ? await supabase.from("courses").select("id, title, code, color, icon").in("id", courseIds) : { data: [] };
  const courses = new Map((courseRows ?? []).map((c) => [c.id as string, c as { id: string; title: string; code: string; color: string; icon: string }]));
  const gradeByCourse = new Map(grades.map((g) => [g.course_id, g]));
  const o = overview.get(studentId);
  type Sub = { id: string; status: SubmissionStatus; submitted_at: string | null; assignment: { id: string; title: string; total_marks: number; course: { code: string } | null } | null; grade: { marks: number; grade: string | null } | { marks: number; grade: string | null }[] | null };
  const submissions = (subs ?? []) as unknown as Sub[];
  type Att = { id: string; status: AttendanceStatus; attendance_date: string; course: { code: string } | null };
  const records = (attendance ?? []) as unknown as Att[];
  const gradeOf = (s: Sub) => (Array.isArray(s.grade) ? s.grade[0] ?? null : s.grade);

  return (
    <>
      <PageHeader title={profile.full_name} subtitle="Student profile" backHref={`/${role}/students`} action={actions} />
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5">
          <Card className="p-6 text-center">
            <Avatar name={profile.full_name} src={profile.avatar_url} size={88} ring className="mx-auto" />
            <h2 className="mt-3 text-lg font-bold text-ink">{profile.full_name}</h2>
            <p className="mt-1 flex items-center justify-center gap-1.5 text-xs text-muted">
              <Mail className="h-3.5 w-3.5" /> {profile.email}
            </p>
            <div className="mt-2 flex justify-center gap-2">
              <Badge tone={profile.status === "active" ? "green" : "red"}>{profile.status === "active" ? "Active" : "Inactive"}</Badge>
              <Badge tone="gray">Joined {formatDate(profile.created_at, tz)}</Badge>
            </div>
            <div className="mt-5 grid grid-cols-3 divide-x divide-line rounded-2xl bg-background py-3">
              <div>
                <p className="text-lg font-bold text-ink">{o?.average_progress ?? 0}%</p>
                <p className="text-[11px] text-muted">Progress</p>
              </div>
              <div>
                <p className="text-lg font-bold text-ink">{o?.attendance_rate == null ? "—" : `${o.attendance_rate}%`}</p>
                <p className="text-[11px] text-muted">Attendance</p>
              </div>
              <div>
                <p className="text-lg font-bold text-ink">{o?.average_grade == null ? "—" : `${Math.round(o.average_grade)}%`}</p>
                <p className="text-[11px] text-muted">Avg grade</p>
              </div>
            </div>
            <ButtonLink href={`/${role}/messages/${profile.id}`} variant="secondary" className="mt-5 w-full">
              <MessageSquareText className="h-4 w-4" /> Send message
            </ButtonLink>
          </Card>
          {aside}
          <Card className="p-5">
            <CardHeader title="Recent Attendance" />
            {records.length ? (
              <ul className="mt-3 divide-y divide-line/70">
                {records.map((r) => (
                  <li key={r.id} className="flex items-center justify-between py-2 text-[13px]">
                    <span className="text-ink-soft">
                      {r.course?.code} · {formatDate(`${r.attendance_date}T12:00:00Z`, "UTC")}
                    </span>
                    <span className={cn("font-semibold capitalize", attendanceText[r.status])}>{r.status}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-muted">No attendance records.</p>
            )}
          </Card>
        </div>
        <div className="space-y-5 lg:col-span-2">
          <Card className="p-5">
            <CardHeader title="Courses" />
            <ul className="mt-4 space-y-4">
              {progress.map((p) => {
                const c = courses.get(p.course_id);
                const g = gradeByCourse.get(p.course_id);
                const t = toneOf(c?.color);
                return (
                  <li key={p.course_id} className="flex items-center gap-3.5">
                    <IconBox tone={c?.color ?? "purple"}>
                      <CourseIcon icon={c?.icon} />
                    </IconBox>
                    <div className="min-w-0 flex-1">
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <Link href={`/${role}/courses/${p.course_id}`} className="truncate text-sm font-semibold text-ink hover:text-primary">
                          {c?.title}
                        </Link>
                        <span className="shrink-0 text-xs text-muted">
                          {p.completed_lessons}/{p.total_lessons} lessons{p.enrollment_status === "completed" ? " · Completed" : ""}
                        </span>
                      </div>
                      <ProgressBar value={p.progress} barClassName={t.bar} className="bg-[#f1f1f7]" label={`${c?.title} progress`} />
                    </div>
                    <div className="w-14 text-right">
                      <p className={cn("text-sm font-bold", t.text)}>{p.progress}%</p>
                      <p className="text-[11px] font-semibold text-primary">{g ? `${g.letter} · ${g.grade_points.toFixed(1)}` : "—"}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>
          <Card className="p-5">
            <CardHeader title="Performance" action={<span className="text-xs text-muted">Last 3 months</span>} />
            <PerformanceChart data={performance} height={200} id={`student-${studentId}`} />
          </Card>
          <Card className="p-5">
            <CardHeader title="Recent Submissions" />
            {submissions.length ? (
              <ul className="mt-3 divide-y divide-line/70">
                {submissions.map((s) => {
                  const g = gradeOf(s);
                  return (
                    <li key={s.id}>
                      <Link href={`/${role}/assignments/${s.assignment?.id}?submission=${s.id}`} className="flex items-center gap-3 py-2.5 hover:opacity-80">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-ink">{s.assignment?.title}</p>
                          <p className="text-xs text-muted">
                            {s.assignment?.course?.code} · {s.submitted_at ? formatDateTime(s.submitted_at, tz) : "—"}
                          </p>
                        </div>
                        {g ? (
                          <span className="text-sm font-semibold text-ink">
                            {Number(g.marks)}/{Number(s.assignment?.total_marks)} <span className="text-primary">{g.grade}</span>
                          </span>
                        ) : (
                          <Badge tone="blue">To review</Badge>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-muted">No submissions yet.</p>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
