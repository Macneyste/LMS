import type { ReactNode } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { useQueries, useQuery } from "@tanstack/react-query";
import { Mail, MessageSquareText, Users } from "lucide-react";
import { PerformanceChart } from "@/components/charts/performance-chart";
import { CourseIcon } from "@/components/icons";
import { PageHeader } from "@/components/layout/page-header";
import { useShell } from "@/components/layout/shell-context";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/form";
import { IconBox } from "@/components/ui/icon-box";
import { PageLoader, QueryState } from "@/components/ui/query-state";
import { ProgressBar } from "@/components/ui/progress-bar";
import { api } from "@/lib/api";
import { formatDate, formatDateTime, relativeTime } from "@/lib/dates";
import { cn, humanize, toneOf } from "@/lib/utils";
import { CourseChips, useManagedCourses } from "./assignments";

interface CourseStudentRow {
  status: string;
  student: { id: string; fullName: string; email: string; avatarUrl: string | null; studentNumber: string | null };
  progress: number;
  lastActivityAt: string | null;
  attendanceRate: number | null;
  averageGrade: number | null;
}

export interface RosterStudent {
  id: string;
  fullName: string;
  email: string;
  avatarUrl: string | null;
  status?: string;
  codes: string[];
  progress: number | null;
  attendanceRate: number | null;
  averageGrade: number | null;
  lastActivityAt: string | null;
}

function tone(value: number | null | undefined, good: number, ok: number) {
  if (value == null) return "text-muted";
  return value >= good ? "text-success-600" : value >= ok ? "text-warning-600" : "text-danger";
}

const mean = (values: (number | null)[]) => {
  const nums = values.filter((v): v is number => v != null);
  return nums.length ? Math.round(nums.reduce((t, v) => t + v, 0) / nums.length) : null;
};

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
        {students.map((s) => (
          <li key={s.id}>
            <Link
              to={hrefFor(s.id)}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4 py-3.5 hover:bg-primary-50/50 sm:px-5 lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)_minmax(0,1.4fr)_90px_90px_110px]"
            >
              <span className="flex min-w-0 items-center gap-3">
                <Avatar name={s.fullName} src={s.avatarUrl} size={38} />
                <span className="min-w-0">
                  <span className="flex items-center gap-2 truncate text-sm font-semibold text-ink">
                    {s.fullName}
                    {s.status && s.status !== "ACTIVE" ? <span className="rounded-full bg-danger-light px-1.5 text-[10px] font-semibold text-danger">{humanize(s.status)}</span> : null}
                  </span>
                  <span className="block truncate text-xs text-muted">{s.email}</span>
                </span>
              </span>
              <span className="truncate text-right text-xs text-ink-soft lg:text-left">{s.codes.join(", ") || "—"}</span>
              <span className="col-span-2 flex items-center gap-2 lg:col-span-1">
                <ProgressBar value={s.progress ?? 0} className="flex-1" label={`${s.fullName} progress`} />
                <span className="w-9 text-right text-xs font-semibold text-primary">{s.progress ?? 0}%</span>
              </span>
              <span className={cn("hidden text-right text-sm font-semibold lg:block", tone(s.attendanceRate, 85, 70))}>{s.attendanceRate == null ? "—" : `${s.attendanceRate}%`}</span>
              <span className={cn("hidden text-right text-sm font-semibold lg:block", tone(s.averageGrade, 80, 60))}>{s.averageGrade == null ? "—" : `${Math.round(s.averageGrade)}%`}</span>
              <span className="hidden text-right text-xs text-muted lg:block">{s.lastActivityAt ? relativeTime(s.lastActivityAt) : "—"}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Students across the teacher's courses, merged from each course roster. */
export function StaffStudentsPage() {
  const { user } = useShell();
  const [params, setParams] = useSearchParams();
  const courses = useManagedCourses();
  const list = courses.data ?? [];
  const selected = list.some((c) => c.id === params.get("course")) ? params.get("course")! : undefined;
  const scope = selected ? list.filter((c) => c.id === selected) : list;
  const rosters = useQueries({
    queries: scope.map((c) => ({
      queryKey: ["courses", c.id, "students"],
      queryFn: () => api.courses.students(c.id),
      select: (d: Record<string, unknown>[]) => d as unknown as CourseStudentRow[],
    })),
  });
  const q = (params.get("q") ?? "").trim().toLowerCase();
  const base = `/${user.segment}/students`;

  const merged = new Map<string, RosterStudent & { studentNumber: string | null; rows: CourseStudentRow[] }>();
  scope.forEach((c, i) => {
    for (const row of rosters[i]?.data ?? []) {
      if (row.status === "DROPPED") continue;
      const entry = merged.get(row.student.id) ?? { ...row.student, codes: [], rows: [], progress: null, attendanceRate: null, averageGrade: null, lastActivityAt: null };
      entry.codes.push(c.code);
      entry.rows.push(row);
      merged.set(row.student.id, entry);
    }
  });
  const students = [...merged.values()]
    .map((s) => ({
      ...s,
      progress: mean(s.rows.map((r) => r.progress)),
      attendanceRate: mean(s.rows.map((r) => r.attendanceRate)),
      averageGrade: mean(s.rows.map((r) => r.averageGrade)),
      lastActivityAt: s.rows.map((r) => r.lastActivityAt).filter(Boolean).sort().at(-1) ?? null,
    }))
    .filter((s) => !q || `${s.fullName} ${s.email} ${s.studentNumber ?? ""}`.toLowerCase().includes(q))
    .sort((a, b) => a.fullName.localeCompare(b.fullName));
  const loading = courses.isPending || rosters.some((r) => r.isPending);

  return (
    <>
      <PageHeader title="Students" subtitle={`${merged.size} students across your courses`} backHref={`/${user.segment}/dashboard`} />
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <CourseChips selected={selected} hrefFor={(id) => `${base}${id ? `?course=${id}` : ""}`} />
        </div>
        <form
          className="sm:w-64"
          onSubmit={(e) => {
            e.preventDefault();
            const value = String(new FormData(e.currentTarget).get("q") ?? "").trim();
            const next = new URLSearchParams(params);
            if (value) next.set("q", value);
            else next.delete("q");
            setParams(next);
          }}
        >
          <Input name="q" defaultValue={params.get("q") ?? ""} placeholder="Search students…" aria-label="Search students" className="h-10" />
        </form>
      </div>
      {loading ? <PageLoader /> : <StudentRoster students={students} hrefFor={(id) => `${base}/${id}`} />}
    </>
  );
}

const attendanceTone: Record<string, string> = {
  PRESENT: "text-success-600",
  LATE: "text-warning-600",
  ABSENT: "text-danger",
  EXCUSED: "text-info",
};

interface StudentGradeItem {
  id: string;
  marks: number;
  gradeLetter: string;
  publishedAt: string | null;
  gradedAt: string;
  submission: { id: string; assignment: { id: string; title: string; maximumMarks: number; course: { id: string; title: string; code: string } } };
}

export function StudentDetailPage({ actions, aside }: { actions?: (student: { id: string; status: string }) => ReactNode; aside?: (student: { id: string; status: string }) => ReactNode } = {}) {
  const { studentId = "" } = useParams();
  const { user } = useShell();
  const tz = user.timeZone;
  const detail = useQuery({ queryKey: ["students", studentId], queryFn: () => api.students.get(studentId) });
  const courses = useQuery({ queryKey: ["students", studentId, "courses"], queryFn: () => api.students.courses(studentId) });
  const attendance = useQuery({ queryKey: ["attendance", "student", studentId], queryFn: () => api.http.get<{ byCourse: unknown[]; records: { id: string; status: string; liveClass: { startTime: string; course: { code: string } } }[] }>(`/students/${studentId}/attendance`) });
  const grades = useQuery({ queryKey: ["grades", "student", studentId], queryFn: () => api.http.get<{ courses: { courseId: string; gradeLetter: string | null; gradePoints: number | null }[]; grades: StudentGradeItem[] }>(`/students/${studentId}/grades`) });
  const performance = useQuery({
    queryKey: ["progress", "performance", "student", studentId],
    queryFn: () => api.progress.performance({ studentId, months: 3 }),
    select: (d) => d.series.map((p) => ({ label: p.label, value: p.score })),
  });

  return (
    <QueryState query={detail}>
      {(raw) => {
        const s = raw as unknown as {
          id: string;
          fullName: string;
          email: string;
          avatarUrl: string | null;
          status: string;
          createdAt: string;
          identifier: string | null;
          studentProfile: { program: string | null; academicLevel: string | null } | null;
          summary: { progress: { overall: number }; gpa: number | null; gpaLabel: string; attendance: { rate: number | null } };
        };
        const gradeByCourse = new Map((grades.data?.courses ?? []).map((g) => [g.courseId, g]));
        return (
          <>
            <PageHeader title={s.fullName} subtitle="Student profile" backHref={`/${user.segment}/students`} action={actions?.(s)} />
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <div className="space-y-5">
                <Card className="p-6 text-center">
                  <Avatar name={s.fullName} src={s.avatarUrl} size={88} ring className="mx-auto" />
                  <h2 className="mt-3 text-lg font-bold text-ink">{s.fullName}</h2>
                  <p className="mt-1 flex items-center justify-center gap-1.5 text-xs text-muted">
                    <Mail className="h-3.5 w-3.5" /> {s.email}
                  </p>
                  {s.studentProfile?.program ? (
                    <p className="mt-1 text-xs text-ink-soft">
                      {[s.identifier, s.studentProfile.program, s.studentProfile.academicLevel].filter(Boolean).join(" · ")}
                    </p>
                  ) : null}
                  <div className="mt-2 flex flex-wrap justify-center gap-2">
                    <Badge tone={s.status === "ACTIVE" ? "green" : s.status === "INVITED" ? "orange" : "red"}>{humanize(s.status)}</Badge>
                    <Badge tone="gray">Joined {formatDate(s.createdAt, tz)}</Badge>
                  </div>
                  <div className="mt-5 grid grid-cols-3 divide-x divide-line rounded-2xl bg-background py-3">
                    <div>
                      <p className="text-lg font-bold text-ink">{s.summary.progress.overall}%</p>
                      <p className="text-[11px] text-muted">Progress</p>
                    </div>
                    <div>
                      <p className="text-lg font-bold text-ink">{s.summary.attendance.rate == null ? "—" : `${s.summary.attendance.rate}%`}</p>
                      <p className="text-[11px] text-muted">Attendance</p>
                    </div>
                    <div>
                      <p className="text-lg font-bold text-ink">{s.summary.gpa == null ? "—" : s.summary.gpa.toFixed(1)}</p>
                      <p className="text-[11px] text-muted">GPA</p>
                    </div>
                  </div>
                  {user.role === "TEACHER" ? <p className="mt-2 text-[11px] text-muted">Figures cover the courses you teach.</p> : null}
                  <ButtonLink to={`/${user.segment}/messages?to=${s.id}`} variant="secondary" className="mt-5 w-full">
                    <MessageSquareText className="h-4 w-4" /> Send message
                  </ButtonLink>
                </Card>
                {aside?.(s)}
                <Card className="p-5">
                  <CardHeader title="Recent Attendance" />
                  {attendance.data?.records.length ? (
                    <ul className="mt-3 divide-y divide-line/70">
                      {attendance.data.records.slice(0, 8).map((r) => (
                        <li key={r.id} className="flex items-center justify-between py-2 text-[13px]">
                          <span className="text-ink-soft">
                            {r.liveClass.course.code} · {formatDate(r.liveClass.startTime, tz)}
                          </span>
                          <span className={cn("font-semibold", attendanceTone[r.status])}>{humanize(r.status)}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-3 text-sm text-muted">{attendance.isPending ? "Loading…" : "No attendance records."}</p>
                  )}
                </Card>
              </div>
              <div className="space-y-5 lg:col-span-2">
                <Card className="p-5">
                  <CardHeader title="Courses" />
                  <QueryState query={courses}>
                    {(rowsRaw) => {
                      const rows = rowsRaw as unknown as { enrollmentId: string; status: string; course: { id: string; title: string; color: string; icon: string }; progress: number; completedLessons: number; totalLessons: number }[];
                      return rows.length ? (
                        <ul className="mt-4 space-y-4">
                          {rows.map((p) => {
                            const g = gradeByCourse.get(p.course.id);
                            const t = toneOf(p.course.color);
                            return (
                              <li key={p.enrollmentId} className="flex items-center gap-3.5">
                                <IconBox tone={p.course.color}>
                                  <CourseIcon icon={p.course.icon} />
                                </IconBox>
                                <div className="min-w-0 flex-1">
                                  <div className="mb-1.5 flex items-center justify-between gap-2">
                                    <Link to={`/${user.segment}/courses/${p.course.id}`} className="truncate text-sm font-semibold text-ink hover:text-primary">
                                      {p.course.title}
                                    </Link>
                                    <span className="shrink-0 text-xs text-muted">
                                      {p.completedLessons}/{p.totalLessons} lessons{p.status !== "ACTIVE" ? ` · ${humanize(p.status)}` : ""}
                                    </span>
                                  </div>
                                  <ProgressBar value={p.progress} barClassName={t.bar} className="bg-[#f1f1f7]" label={`${p.course.title} progress`} />
                                </div>
                                <div className="w-14 text-right">
                                  <p className={cn("text-sm font-bold", t.text)}>{p.progress}%</p>
                                  <p className="text-[11px] font-semibold text-primary">{g?.gradeLetter ? `${g.gradeLetter} · ${g.gradePoints?.toFixed(1)}` : "—"}</p>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      ) : (
                        <p className="mt-3 text-sm text-muted">Not enrolled in any courses.</p>
                      );
                    }}
                  </QueryState>
                </Card>
                <Card className="p-5">
                  <CardHeader title="Performance" action={<span className="text-xs text-muted">Last 3 months</span>} />
                  <PerformanceChart data={performance.data ?? []} height={200} id={`student-${studentId}`} />
                </Card>
                <Card className="p-5">
                  <CardHeader title="Recent Grades" />
                  {grades.data?.grades.length ? (
                    <ul className="mt-3 divide-y divide-line/70">
                      {grades.data.grades.slice(0, 8).map((g) => (
                        <li key={g.id}>
                          <Link to={`/${user.segment}/assignments/${g.submission.assignment.id}?submission=${g.submission.id}`} className="flex items-center gap-3 py-2.5 hover:opacity-80">
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium text-ink">{g.submission.assignment.title}</p>
                              <p className="text-xs text-muted">
                                {g.submission.assignment.course.code} · graded {formatDateTime(g.gradedAt, tz)}
                                {!g.publishedAt ? " · not published" : ""}
                              </p>
                            </div>
                            <span className="text-sm font-semibold text-ink">
                              {g.marks}/{g.submission.assignment.maximumMarks} <span className="text-primary">{g.gradeLetter}</span>
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-3 text-sm text-muted">{grades.isPending ? "Loading…" : "No grades yet."}</p>
                  )}
                </Card>
              </div>
            </div>
          </>
        );
      }}
    </QueryState>
  );
}
