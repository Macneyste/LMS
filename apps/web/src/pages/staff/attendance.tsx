import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck2, ChevronRight, Users } from "lucide-react";
import { ATTENDANCE_STATUSES, type AttendanceStatus } from "@learnova/constants";
import type { LiveClass } from "@learnova/shared-types";
import { RingProgress } from "@/components/charts/arc-gauge";
import { CourseIcon } from "@/components/icons";
import { PageHeader } from "@/components/layout/page-header";
import { useShell } from "@/components/layout/shell-context";
import { Avatar } from "@/components/ui/avatar";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import { IconBox } from "@/components/ui/icon-box";
import { ProgressBar } from "@/components/ui/progress-bar";
import { QueryState } from "@/components/ui/query-state";
import { SubmitButton } from "@/components/ui/submit-button";
import { api, errorMessage } from "@/lib/api";
import { formatDate, formatTime } from "@/lib/dates";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/utils";
import { useManagedCourses } from "./assignments";

const options: { value: AttendanceStatus; label: string; active: string }[] = [
  { value: "PRESENT", label: "Present", active: "bg-success text-white border-success" },
  { value: "LATE", label: "Late", active: "bg-warning text-white border-warning" },
  { value: "ABSENT", label: "Absent", active: "bg-danger text-white border-danger" },
  { value: "EXCUSED", label: "Excused", active: "bg-info text-white border-info" },
];

export function StaffAttendancePage() {
  const { user } = useShell();
  const tz = user.timeZone;
  const [params] = useSearchParams();
  const courses = useManagedCourses();
  const list = courses.data ?? [];
  const selected = list.some((c) => c.id === params.get("course")) ? params.get("course")! : undefined;
  const base = `/${user.segment}/attendance`;
  const summary = useQuery({ queryKey: ["attendance", "summary", selected], queryFn: () => api.attendance.summary({ courseId: selected }) });
  const perCourse = useQueries({
    queries: list.map((c) => ({ queryKey: ["attendance", "summary", c.id], queryFn: () => api.attendance.summary({ courseId: c.id }) })),
  });
  const today = useQuery({ queryKey: ["live-classes", "attendance", "today", selected], queryFn: () => api.liveClasses.list({ courseId: selected, scope: "today", pageSize: 20 }) });
  const past = useQuery({ queryKey: ["live-classes", "attendance", "past", selected], queryFn: () => api.liveClasses.list({ courseId: selected, scope: "past", pageSize: 40 }) });

  const now = useNow();
  const seen = new Set<string>();
  const classes: LiveClass[] = [...[...(today.data?.data ?? [])].reverse(), ...(past.data?.data ?? [])].filter(
    (c) => c.status !== "CANCELLED" && new Date(c.startTime).getTime() <= now + 15 * 60_000 && !seen.has(c.id) && Boolean(seen.add(c.id)),
  );

  return (
    <>
      <PageHeader title="Attendance" subtitle="Take attendance and track participation" backHref={`/${user.segment}/dashboard`} />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="space-y-5">
          <Card className="p-5 text-center">
            <QueryState query={summary}>
              {(s) => (
                <>
                  <RingProgress value={s.rate ?? 0} className="mx-auto h-40 w-40" label="Attendance rate">
                    <span className="text-3xl font-bold text-ink">{s.rate == null ? "—" : `${s.rate}%`}</span>
                    <span className="text-xs text-muted">Last 30 days</span>
                  </RingProgress>
                  <div className="mt-5 grid grid-cols-3 divide-x divide-line rounded-2xl bg-background py-3">
                    <div>
                      <p className="text-lg font-bold text-success-600">{s.attended}</p>
                      <p className="text-[11px] text-muted">Present</p>
                    </div>
                    <div>
                      <p className="text-lg font-bold text-danger">{s.absent}</p>
                      <p className="text-[11px] text-muted">Absent</p>
                    </div>
                    <div>
                      <p className="text-lg font-bold text-ink">{s.total}</p>
                      <p className="text-[11px] text-muted">Records</p>
                    </div>
                  </div>
                  <p className="mt-3 text-[11px] text-muted">Late counts as attended; excused absences are left out of the rate.</p>
                </>
              )}
            </QueryState>
          </Card>
          <Card className="p-5">
            <CardHeader title="By Course" />
            <ul className="mt-4 space-y-3.5">
              {list.map((c, i) => {
                const s = perCourse[i]?.data;
                return (
                  <li key={c.id}>
                    <Link to={`${base}?course=${c.id}`} preventScrollReset className={cn("block rounded-lg", selected === c.id && "ring-2 ring-primary/30 ring-offset-4")}>
                      <div className="mb-1.5 flex justify-between text-[13px]">
                        <span className="font-medium text-ink">{c.title}</span>
                        <span className="font-semibold text-ink">{s?.total && s.rate != null ? `${s.rate}%` : "—"}</span>
                      </div>
                      <ProgressBar value={s?.rate ?? 0} barClassName="bg-success" className="bg-success-light" label={`${c.title} attendance`} />
                    </Link>
                  </li>
                );
              })}
            </ul>
            {selected ? (
              <Link to={base} className="mt-4 inline-block text-[13px] font-semibold text-primary hover:underline">
                Show all courses
              </Link>
            ) : null}
          </Card>
        </div>
        <section className="lg:col-span-2">
          <h2 className="mb-3 text-base font-semibold text-ink">Classes</h2>
          <QueryState query={past}>
            {() =>
              classes.length === 0 ? (
                <EmptyState icon={<CalendarCheck2 />} title="No classes yet" description="Classes appear here once they start." />
              ) : (
                <ul className="space-y-3">
                  {classes.map((r) => (
                    <li key={r.id}>
                      <Link to={`${base}/${r.id}`} className="flex items-center gap-3.5 rounded-2xl border border-line/70 bg-card p-3.5 shadow-card hover:border-primary/30">
                        <IconBox tone={r.course.color}>
                          <CourseIcon icon={r.course.icon} />
                        </IconBox>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-ink">{r.title}</p>
                          <p className="text-xs text-muted">
                            {r.course.code} · {formatDate(r.startTime, tz)} · {formatTime(r.startTime, tz)}
                          </p>
                        </div>
                        <span
                          className={cn(
                            "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                            r.attendanceCount ? "bg-success-light text-success-600" : "bg-warning-light text-warning-600",
                          )}
                        >
                          {r.attendanceCount ? `${r.attendanceCount} marked` : "Not taken"}
                        </span>
                        <ChevronRight className="h-4 w-4 text-muted" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )
            }
          </QueryState>
        </section>
      </div>
    </>
  );
}

type RosterEntry = Awaited<ReturnType<typeof api.attendance.roster>>["roster"][number];

function Roster({ classId, roster }: { classId: string; roster: RosterEntry[] }) {
  const qc = useQueryClient();
  const [marks, setMarks] = useState<Record<string, AttendanceStatus>>(() =>
    Object.fromEntries(roster.map((r) => [r.student.id, (r.status as AttendanceStatus | null) ?? "PRESENT"])),
  );
  const [notes, setNotes] = useState<Record<string, string>>(() => Object.fromEntries(roster.map((r) => [r.student.id, r.note ?? ""])));
  const save = useMutation({
    mutationFn: () =>
      api.attendance.bulk({
        liveClassId: classId,
        records: roster.map((r) => ({ studentId: r.student.id, status: marks[r.student.id], ...(notes[r.student.id]?.trim() ? { note: notes[r.student.id].trim() } : {}) })),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["attendance"] });
      qc.invalidateQueries({ queryKey: ["live-classes"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
  const count = (status: AttendanceStatus) => Object.values(marks).filter((m) => m === status).length;
  const setAll = (status: AttendanceStatus) => setMarks(Object.fromEntries(roster.map((r) => [r.student.id, status])));

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <FormMessage state={save.isError ? { ok: false, message: errorMessage(save.error) } : save.isSuccess ? { ok: true, message: `Attendance saved for ${save.data.saved} students.` } : null} />
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-background p-3 text-xs">
        <div className="flex flex-wrap gap-3 font-medium text-ink-soft">
          {options.map((o) => (
            <span key={o.value}>
              {o.label}: <b className="text-ink">{count(o.value)}</b>
            </span>
          ))}
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => setAll("PRESENT")} className="rounded-lg px-2.5 py-1 font-semibold text-success-600 hover:bg-success-light">
            All present
          </button>
          <button type="button" onClick={() => setAll("ABSENT")} className="rounded-lg px-2.5 py-1 font-semibold text-danger hover:bg-danger-light">
            All absent
          </button>
        </div>
      </div>
      <ul className="divide-y divide-line/70 rounded-2xl border border-line/70 bg-card">
        {roster.map((r) => (
          <li key={r.student.id} className="space-y-2 p-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <Avatar name={r.student.fullName} src={r.student.avatarUrl} size={36} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{r.student.fullName}</p>
                  <p className="text-[11px] text-muted">
                    {r.student.studentNumber ?? ""}
                    {r.status == null ? `${r.student.studentNumber ? " · " : ""}not marked` : ""}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label={`Attendance for ${r.student.fullName}`}>
                {options.map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    role="radio"
                    aria-checked={marks[r.student.id] === o.value}
                    onClick={() => setMarks((m) => ({ ...m, [r.student.id]: o.value }))}
                    className={cn(
                      "rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors",
                      marks[r.student.id] === o.value ? o.active : "border-line text-muted hover:border-line-strong hover:text-ink",
                    )}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </div>
            {marks[r.student.id] !== "PRESENT" || notes[r.student.id] ? (
              <Input
                value={notes[r.student.id] ?? ""}
                onChange={(e) => setNotes((n) => ({ ...n, [r.student.id]: e.target.value }))}
                maxLength={500}
                placeholder="Note (optional)"
                aria-label={`Note for ${r.student.fullName}`}
                className="h-9 text-[13px]"
              />
            ) : null}
          </li>
        ))}
      </ul>
      <SubmitButton pending={save.isPending} pendingLabel="Saving…">
        Save attendance
      </SubmitButton>
    </form>
  );
}

export function TakeAttendancePage() {
  const { classId = "" } = useParams();
  const { user } = useShell();
  const tz = user.timeZone;
  const item = useQuery({ queryKey: ["live-classes", classId], queryFn: () => api.liveClasses.get(classId) });
  const roster = useQuery({ queryKey: ["attendance", "roster", classId], queryFn: () => api.attendance.roster(classId) });
  return (
    <QueryState query={item}>
      {(c) => (
        <>
          <PageHeader title="Take Attendance" subtitle={`${c.course.title} · ${c.title}`} backHref={`/${user.segment}/attendance`} />
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <QueryState query={roster}>
                {(r) =>
                  c.status === "CANCELLED" ? (
                    <EmptyState icon={<CalendarCheck2 />} title="This class was cancelled" description="Attendance is not taken for cancelled classes." />
                  ) : new Date(c.startTime).getTime() > Date.now() + 15 * 60_000 ? (
                    <EmptyState icon={<CalendarCheck2 />} title="Not started yet" description="Attendance can be taken once the class begins." />
                  ) : r.roster.length ? (
                    <Roster key={r.roster.map((x) => `${x.student.id}:${x.status}`).join()} classId={classId} roster={r.roster} />
                  ) : (
                    <EmptyState icon={<Users />} title="No students enrolled in this course" />
                  )
                }
              </QueryState>
            </div>
            <Card className="h-fit p-5">
              <p className="text-sm font-semibold text-ink">{c.title}</p>
              <p className="mt-1 text-xs text-muted">
                {formatDate(c.startTime, tz)} · {formatTime(c.startTime, tz)} – {formatTime(c.endTime, tz)}
              </p>
              {roster.data ? (
                <div className="mt-4 rounded-xl bg-background p-3 text-sm">
                  {(() => {
                    const marked = roster.data.roster.filter((x) => x.status);
                    const present = marked.filter((x) => x.status === "PRESENT" || x.status === "LATE").length;
                    const counted = marked.filter((x) => x.status !== "EXCUSED").length;
                    return (
                      <>
                        <p className="text-ink-soft">
                          Recorded: <b className="text-ink">{marked.length}</b> of {roster.data.roster.length}
                        </p>
                        <p className="mt-1 text-ink-soft">
                          Present: <b className="text-ink">{present}</b> ({counted ? Math.round((present / counted) * 100) : 0}%)
                        </p>
                      </>
                    );
                  })()}
                </div>
              ) : null}
              <p className="mt-3 text-[11px] text-muted">Statuses: {ATTENDANCE_STATUSES.map((s) => s.toLowerCase()).join(", ")}. Students are notified when marked absent.</p>
              <Link to={`/${user.segment}/live-classes/${c.id}`} className="mt-4 inline-block text-[13px] font-semibold text-primary hover:underline">
                View class
              </Link>
            </Card>
          </div>
        </>
      )}
    </QueryState>
  );
}
