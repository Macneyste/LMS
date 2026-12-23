import { useEffect } from "react";
import { Link } from "react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Award, CalendarCheck2, Star, Trophy } from "lucide-react";
import type { AttendanceStatus } from "@learnova/constants";
import { BadgeMedal } from "@/components/achievements/badge-medal";
import { ArcGauge, RingProgress } from "@/components/charts/arc-gauge";
import { BarChart } from "@/components/charts/bar-chart";
import { PerformanceChart } from "@/components/charts/performance-chart";
import { PeriodSelect, usePeriod } from "@/components/dashboard/period-select";
import { CourseIcon } from "@/components/icons";
import { TrophyIllustration } from "@/components/illustrations/trophy";
import { PageHeader } from "@/components/layout/page-header";
import { useShell } from "@/components/layout/shell-context";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { IconBox } from "@/components/ui/icon-box";
import { ProgressBar } from "@/components/ui/progress-bar";
import { PageLoader, QueryState } from "@/components/ui/query-state";
import { api } from "@/lib/api";
import { formatDate, formatTime } from "@/lib/dates";
import { performanceRanges, type PerformanceRange } from "@/lib/types";
import { cn, firstName, percent, toneOf } from "@/lib/utils";
import { usePerformance } from "./dashboard";

export const attendanceText: Record<AttendanceStatus, { label: string; className: string }> = {
  PRESENT: { label: "Present", className: "text-success-600" },
  LATE: { label: "Late", className: "text-warning-600" },
  ABSENT: { label: "Absent", className: "text-danger" },
  EXCUSED: { label: "Excused", className: "text-info" },
};

export function StudentAttendancePage() {
  const { user } = useShell();
  const summary = useQuery({ queryKey: ["attendance", "summary"], queryFn: () => api.attendance.summary() });
  const rows = useQuery({ queryKey: ["attendance", "mine"], queryFn: () => api.attendance.list({ pageSize: 30 }), select: (p) => p.data });

  return (
    <>
      <PageHeader title="Attendance" subtitle="Your attendance over the last 30 days" backHref="/student/dashboard" />
      <QueryState query={summary}>
        {(s) => {
          const rate = s.rate ?? 0;
          const stats = [
            { label: "Present", value: s.present + s.late, className: "text-success-600" },
            { label: "Absent", value: s.absent, className: "text-danger" },
            { label: "Total", value: s.total, className: "text-ink" },
          ];
          return (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <div className="space-y-5">
                <Card className="p-6">
                  <RingProgress value={rate} className="mx-auto h-44 w-44" label="Attendance this month">
                    <span className="text-[34px] font-bold leading-none text-ink">{s.rate == null ? "—" : `${rate}%`}</span>
                    <span className="mt-1.5 text-xs font-medium text-muted">This Month</span>
                  </RingProgress>
                  <div className="mt-6 grid grid-cols-3 divide-x divide-line rounded-2xl bg-background py-3 text-center">
                    {stats.map((x) => (
                      <div key={x.label}>
                        <p className={cn("text-xl font-bold", x.className)}>{x.value}</p>
                        <p className="mt-0.5 text-[11px] font-medium text-muted">{x.label}</p>
                      </div>
                    ))}
                  </div>
                  {s.rate != null && s.rate < s.minimumPercentage ? (
                    <p className="mt-4 rounded-xl bg-danger-light px-3.5 py-2.5 text-xs font-medium text-danger-600">
                      Below the required {s.minimumPercentage}% attendance.
                    </p>
                  ) : null}
                </Card>
                <Card className="hidden p-5 lg:block">
                  <CardHeader title="By Course" />
                  <ul className="mt-4 space-y-4">
                    {s.courses.map((c) => (
                      <li key={c.course.id}>
                        <div className="mb-1.5 flex justify-between text-[13px]">
                          <span className="font-medium text-ink">{c.course.title}</span>
                          <span className="font-semibold text-ink">{c.rate == null ? "—" : `${c.rate}%`}</span>
                        </div>
                        <ProgressBar value={c.rate ?? 0} barClassName="bg-success" className="bg-success-light" />
                      </li>
                    ))}
                  </ul>
                </Card>
              </div>

              <section className="lg:col-span-2">
                <h2 className="mb-3 text-base font-semibold text-ink">Recent Classes</h2>
                {!rows.data ? (
                  <PageLoader />
                ) : rows.data.length === 0 ? (
                  <EmptyState icon={<CalendarCheck2 />} title="No attendance recorded yet" />
                ) : (
                  <ul className="space-y-3">
                    {rows.data.map((r) => (
                      <li key={r.id} className="flex items-center gap-3.5 rounded-2xl border border-line/70 bg-card p-3.5 shadow-card">
                        <IconBox tone={r.course.color}>
                          <CourseIcon icon={r.course.icon} />
                        </IconBox>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-ink">{r.course.title}</p>
                          <p className="text-xs text-muted">
                            {formatDate(r.liveClass.startTime, user.timeZone)} · {formatTime(r.liveClass.startTime, user.timeZone)}
                          </p>
                        </div>
                        <span className={cn("text-[13px] font-semibold", attendanceText[r.status].className)}>{attendanceText[r.status].label}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          );
        }}
      </QueryState>
    </>
  );
}

export function StudentGradesPage() {
  const gpa = useQuery({ queryKey: ["grades", "gpa"], queryFn: () => api.grades.gpa() });
  const courses = useQuery({ queryKey: ["courses", "mine"], queryFn: () => api.courses.list({ pageSize: 100 }), select: (p) => p.data });

  return (
    <>
      <PageHeader title="Grades" subtitle="Calculated from your published grades" backHref="/student/dashboard" />
      <QueryState query={gpa}>
        {(g) => {
          const graded = g.courses.filter((c) => c.gradedCount > 0);
          if (graded.length === 0) return <EmptyState icon={<Award />} title="No grades yet" description="Your GPA appears once your first grade is published." />;
          const completedIds = new Set((courses.data ?? []).filter((c) => c.enrollment?.status === "COMPLETED").map((c) => c.id));
          const current = graded.filter((c) => !completedIds.has(c.courseId));
          const past = graded.filter((c) => completedIds.has(c.courseId));
          const chartData = graded.map((c) => ({ label: c.code, you: c.gradePoints }));
          const List = ({ list }: { list: typeof graded }) => (
            <ul className="space-y-3">
              {list.map((c) => (
                <li key={c.courseId} className="flex items-center gap-3.5 rounded-2xl border border-line/70 bg-card p-3.5 shadow-card">
                  <IconBox tone={c.color}>
                    <CourseIcon icon={c.icon} />
                  </IconBox>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">{c.title}</p>
                    <p className="text-xs text-muted">
                      {c.gradedCount} graded · {c.averagePercentage}% average · {c.credits} credits
                    </p>
                  </div>
                  <span className="w-9 text-center text-sm font-bold text-primary">{c.gradeLetter}</span>
                  <span className="w-10 text-right text-sm font-semibold text-ink">{c.gradePoints?.toFixed(1)}</span>
                </li>
              ))}
            </ul>
          );
          return (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <div className="space-y-5">
                <Card className="flex items-center gap-4 p-5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-muted">GPA</p>
                    <p className="mt-1 text-[32px] font-bold leading-none text-ink">
                      {g.gpa?.toFixed(1) ?? "—"} <span className="text-base font-medium text-muted">/ {g.scale}</span>
                    </p>
                    <p className="mt-2 text-sm font-semibold text-success-600">{g.label}</p>
                  </div>
                  <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-success-light text-success-600">
                    <Star className="h-7 w-7 fill-current" />
                  </span>
                </Card>
                <Card className="p-5">
                  <CardHeader title="Subject Performance" />
                  <div className="mt-3 flex items-center gap-4 text-xs text-muted">
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-primary" /> Grade points
                    </span>
                  </div>
                  <BarChart data={chartData} series={[{ key: "you", label: "Grade points", color: "#6C5CE7" }]} domain={[0, g.scale]} height={210} />
                </Card>
              </div>
              <div className="space-y-6 lg:col-span-2">
                <section>
                  <h2 className="mb-3 text-base font-semibold text-ink">Subjects</h2>
                  <List list={current.length ? current : graded} />
                </section>
                {current.length && past.length ? (
                  <section>
                    <h2 className="mb-3 text-base font-semibold text-ink">Completed Courses</h2>
                    <List list={past} />
                  </section>
                ) : null}
              </div>
            </div>
          );
        }}
      </QueryState>
    </>
  );
}

export function StudentProgressPage() {
  const overview = useQuery({ queryKey: ["progress", "overview"], queryFn: () => api.progress.overview() });
  const courses = useQuery({ queryKey: ["progress", "courses"], queryFn: () => api.progress.courses() });
  const range = usePeriod<PerformanceRange>("performance", performanceRanges);
  const performance = usePerformance(range);

  return (
    <>
      <PageHeader title="Progress" subtitle="Your learning progress across all courses" backHref="/student/dashboard" />
      <QueryState query={overview}>
        {({ progress: snapshot }) => {
          const message = snapshot.completed >= 75 ? "Excellent progress!" : snapshot.completed >= 40 ? "Good progress!" : "Keep going!";
          const active = (courses.data ?? []).filter((c) => c.enrollmentStatus !== "DROPPED");
          return (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <div className="space-y-5 lg:col-span-1">
                <Card className="p-5">
                  <CardHeader title="Overall Progress" />
                  <ArcGauge
                    id="overall-progress"
                    value={snapshot.completed}
                    sweep={180}
                    strokeWidth={16}
                    colors={["#86d6b1", "#65C69A", "#3fae7c"]}
                    trackColor="#EAF7F1"
                    className="mx-auto mt-4 w-full max-w-[240px]"
                    label="Overall progress"
                  >
                    <span className="mt-10 text-[30px] font-bold leading-none text-ink">{snapshot.completed}%</span>
                    <span className="mt-1 text-xs font-semibold text-success-600">{message}</span>
                  </ArcGauge>
                  <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="rounded-xl bg-background p-2">
                      <p className="font-bold text-ink">{snapshot.completed}%</p>
                      <p className="text-muted">Completed</p>
                    </div>
                    <div className="rounded-xl bg-background p-2">
                      <p className="font-bold text-ink">{snapshot.inProgress}%</p>
                      <p className="text-muted">In progress</p>
                    </div>
                    <div className="rounded-xl bg-background p-2">
                      <p className="font-bold text-ink">{snapshot.notStarted}%</p>
                      <p className="text-muted">Not started</p>
                    </div>
                  </div>
                </Card>
                <Card className="p-5">
                  <CardHeader title="Performance" action={<PeriodSelect param="performance" value={range} options={performanceRanges} />} />
                  <PerformanceChart data={performance.data ?? []} height={190} id="progress-perf" />
                </Card>
              </div>
              <section className="lg:col-span-2">
                <h2 className="mb-3 text-base font-semibold text-ink">Subjects</h2>
                {courses.isPending ? (
                  <PageLoader />
                ) : (
                  <ul className="space-y-3">
                    {active.map((c) => {
                      const tone = toneOf(c.color);
                      return (
                        <li key={c.courseId}>
                          <Link to={`/student/courses/${c.courseId}`} className="block rounded-2xl border border-line/70 bg-card p-4 shadow-card transition-shadow hover:shadow-pop">
                            <div className="flex items-center gap-3.5">
                              <IconBox tone={c.color}>
                                <CourseIcon icon={c.icon} />
                              </IconBox>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <p className="truncate text-sm font-semibold text-ink">{c.title}</p>
                                  <span className={`text-sm font-semibold ${tone.text}`}>{c.progress}%</span>
                                </div>
                                <p className="text-xs text-muted">
                                  {c.completedLessons} of {c.totalLessons} lessons completed
                                </p>
                                <ProgressBar value={c.progress} className="mt-2 bg-[#f1f1f7]" barClassName={tone.bar} />
                              </div>
                            </div>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>
          );
        }}
      </QueryState>
    </>
  );
}

export function StudentAchievementsPage() {
  const { user } = useShell();
  const query = useQuery({ queryKey: ["achievements"], queryFn: () => api.achievements.list() });

  return (
    <>
      <PageHeader title="Achievements" subtitle="Badges you've earned while learning" backHref="/student/settings" />
      <QueryState query={query}>
        {(a) => {
          const earned = a.items.filter((i) => i.earned).sort((x, y) => (y.earnedAt ?? "").localeCompare(x.earnedAt ?? ""));
          const locked = a.items.filter((i) => !i.earned);
          const featured = earned.slice(0, 8);
          return (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <div className="space-y-5">
                <Card className="bg-brand-gradient relative overflow-hidden border-0 p-5 text-white">
                  <div className="relative z-10 max-w-[60%]">
                    <p className="text-sm font-medium text-white/80">Achievements earned</p>
                    <p className="mt-1 text-[34px] font-bold leading-none">
                      {a.earnedCount}
                      <span className="text-lg font-semibold text-white/70">/{a.totalCount}</span>
                    </p>
                    <ProgressBar value={percent(a.earnedCount, a.totalCount)} className="mt-4 bg-white/25" barClassName="bg-white" label="Achievements earned" />
                    <p className="mt-2 text-xs text-white/80">{a.totalCount - a.earnedCount} more to unlock</p>
                  </div>
                  <TrophyIllustration className="absolute -right-6 bottom-0 w-[55%] max-w-[190px]" />
                </Card>

                <Card className="p-5">
                  <CardHeader title="Badges" />
                  {featured.length === 0 ? (
                    <p className="mt-3 text-sm text-muted">Complete lessons and goals to earn your first badge.</p>
                  ) : (
                    <ul className="mt-4 grid grid-cols-4 gap-2">
                      {featured.map((b) => (
                        <li key={b.id} className="flex flex-col items-center text-center">
                          <BadgeMedal icon={b.icon} color={b.color} />
                          <span className="mt-2 text-[11px] font-semibold leading-tight text-ink">{b.title}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              </div>

              <div className="space-y-6 lg:col-span-2">
                <section>
                  <h2 className="mb-3 text-base font-semibold text-ink">Recent Badges</h2>
                  {earned.length === 0 ? (
                    <EmptyState icon={<Trophy />} title="No badges yet" description="Your first badge is just a lesson away." />
                  ) : (
                    <ul className="space-y-3">
                      {earned.map((b) => (
                        <li key={b.id} className="flex items-center gap-3.5 rounded-2xl border border-line/70 bg-card p-3.5 shadow-card">
                          <BadgeMedal icon={b.icon} color={b.color} size="sm" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-ink">{b.title}</p>
                            <p className="truncate text-xs text-muted">{b.description}</p>
                          </div>
                          {b.earnedAt ? <span className="shrink-0 text-xs text-muted">{formatDate(b.earnedAt, user.timeZone)}</span> : null}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                {locked.length ? (
                  <section>
                    <h2 className="mb-3 text-base font-semibold text-ink">Locked</h2>
                    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {locked.map((b) => (
                        <li key={b.id} className="flex items-center gap-3.5 rounded-2xl border border-line/70 bg-card p-3.5 shadow-card">
                          <BadgeMedal icon={b.icon} color={b.color} size="sm" locked />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <p className="truncate text-sm font-semibold text-ink">{b.title}</p>
                              <span className="text-[11px] font-semibold text-muted">
                                {Math.round(b.current)}/{b.threshold}
                              </span>
                            </div>
                            <p className="truncate text-xs text-muted">{b.description}</p>
                            <ProgressBar value={b.progress} className="mt-2 h-1.5" label={`${b.title} progress`} />
                          </div>
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null}
              </div>
            </div>
          );
        }}
      </QueryState>
    </>
  );
}

/** Full-screen celebration shown after completing a goal or earning a badge. */
export function StudentCelebratePage() {
  const { user } = useShell();
  const celebration = useQuery({ queryKey: ["achievements", "celebration"], queryFn: api.achievements.celebration, staleTime: Infinity });
  const goals = useQuery({ queryKey: ["study-goals", "all"], queryFn: () => api.planner.goals() });
  const mark = useMutation({ mutationFn: (id: string) => api.achievements.celebrate(id) });
  const badge = celebration.data?.achievement ?? null;
  const { mutate } = mark;

  useEffect(() => {
    if (badge) mutate(badge.id);
  }, [badge, mutate]);

  const all = (goals.data ?? []).filter((g) => g.status !== "ARCHIVED");
  const completion = percent(all.filter((g) => g.status === "COMPLETED").length, all.length);

  return (
    <div className="bg-night-gradient fixed inset-0 z-[60] flex flex-col items-center justify-center overflow-y-auto px-6 py-10 text-center text-white">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,rgb(139_124_246/0.35),transparent_60%)]" />
      <div className="relative flex w-full max-w-sm flex-col items-center">
        <TrophyIllustration className="w-64 max-w-full" />
        <h1 className="mt-6 text-[26px] font-bold leading-tight">Great Work, {firstName(user.name)}! 🎉</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-white/75">
          You have completed {completion}% of your goals.
          <br />
          Keep up the amazing progress!
        </p>
        {badge ? (
          <div className="mt-6 w-full rounded-2xl bg-white/10 p-4 text-left backdrop-blur">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-white/60">New badge unlocked</p>
            <div className="flex items-center gap-3">
              <BadgeMedal icon={badge.icon} color={badge.color} size="sm" className="bg-white" />
              <div>
                <p className="text-sm font-semibold">{badge.title}</p>
                <p className="text-xs text-white/65">{badge.description}</p>
              </div>
            </div>
          </div>
        ) : null}
        <Link
          to="/student/achievements"
          className="mt-8 inline-flex h-12 w-full items-center justify-center rounded-full bg-white text-[15px] font-semibold text-primary shadow-pop transition-transform hover:scale-[1.02]"
        >
          View Achievements
        </Link>
        <Link to="/student/planner/goals" className="mt-4 text-sm font-medium text-white/70 hover:text-white">
          Back to goals
        </Link>
      </div>
    </div>
  );
}
