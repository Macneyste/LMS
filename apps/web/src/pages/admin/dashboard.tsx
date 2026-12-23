import { useQuery } from "@tanstack/react-query";
import { Activity, BookOpen, CheckCircle2, GraduationCap, Users } from "lucide-react";
import { BarChart } from "@/components/charts/bar-chart";
import { RecentEnrollmentsCard } from "@/components/admin/recent-enrollments-card";
import { GreetingHeader } from "@/components/dashboard/greeting-header";
import { MobileGreeting } from "@/components/dashboard/mobile-greeting";
import { PerformanceCard } from "@/components/dashboard/performance-card";
import { usePeriod } from "@/components/dashboard/period-select";
import { ScheduleCard } from "@/components/dashboard/schedule-card";
import { StatCard } from "@/components/dashboard/stat-card";
import { useShell } from "@/components/layout/shell-context";
import { CourseCompletionCard } from "@/components/staff/course-completion-card";
import { Card, CardHeader, ViewAllLink } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { QueryState } from "@/components/ui/query-state";
import { api } from "@/lib/api";
import { relativeTime } from "@/lib/dates";
import { performanceRanges, type PerformanceRange } from "@/lib/types";
import { cn, humanize } from "@/lib/utils";
import { usePerformance } from "../student/dashboard";

/** "auth.login" → "Login", "course.created" → "Course created". */
function describeAction(action: string) {
  const [entity, verb] = action.split(".");
  if (!verb) return humanize(entity);
  if (entity === "auth") return humanize(verb);
  return `${humanize(entity)} ${verb.replace(/_/g, " ")}`;
}

export function AdminDashboardPage() {
  const { user } = useShell();
  const dashboard = useQuery({ queryKey: ["dashboard", "admin"], queryFn: api.dashboard.admin });
  const today = useQuery({ queryKey: ["live-classes", "today", "admin"], queryFn: () => api.liveClasses.list({ scope: "today", pageSize: 20 }), select: (p) => p.data });
  const recent = useQuery({ queryKey: ["enrollments", "recent"], queryFn: () => api.enrollments.list({ pageSize: 5, order: "desc" }), select: (p) => p.data });
  const range = usePeriod<PerformanceRange>("performance", performanceRanges);
  const performance = usePerformance(range);

  return (
    <QueryState query={dashboard}>
      {(d) => (
        <>
          <MobileGreeting name={user.name} avatarUrl={user.avatarUrl} tagline="Institution overview" profileHref="/admin/settings" />
          <div className="hidden md:block">
            <GreetingHeader name={user.name} timeZone={user.timeZone} tagline="Here's an overview of your institution today." />
          </div>
          <section aria-label="Overview" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <StatCard label="Total Students" value={d.stats.students} hint={d.stats.invited ? `${d.stats.invited} invited` : "Active accounts"} icon={<GraduationCap />} tone="blue" href="/admin/students" />
            <StatCard label="Teachers" value={d.stats.teachers} hint="Active accounts" icon={<Users />} tone="purple" href="/admin/teachers" />
            <StatCard label="Courses" value={d.stats.activeCourses} hint={d.stats.draftCourses ? `${d.stats.draftCourses} drafts` : "Published"} icon={<BookOpen />} tone="orange" href="/admin/courses" />
            <StatCard
              label="Attendance Rate"
              value={d.stats.attendanceRate == null ? "—" : `${d.stats.attendanceRate}%`}
              hint="Last 30 days"
              icon={<CheckCircle2 />}
              tone="green"
              href="/admin/attendance"
            />
          </section>
          <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
            <ScheduleCard
              className="lg:col-span-7 xl:col-span-5"
              items={today.data ?? []}
              timeZone={user.timeZone}
              viewAllHref="/admin/calendar"
              itemHref={(item) => `/admin/live-classes/${item.id}`}
            />
            <Card className="flex flex-col p-5 lg:col-span-5 xl:col-span-4">
              <CardHeader title="Enrollments" action={<ViewAllLink href="/admin/enrollments" />} />
              <p className="mt-1 text-xs text-muted">
                {d.stats.activeEnrollments} active · {d.stats.pendingGrading} submissions awaiting grading
              </p>
              <div className="mt-3 flex-1">
                <BarChart data={d.enrollmentTrend} series={[{ key: "count", label: "New enrollments", color: "#6C5CE7" }]} height={200} />
              </div>
            </Card>
            <RecentEnrollmentsCard className="lg:col-span-6 xl:col-span-3" items={recent.data ?? []} />
            <CourseCompletionCard className="lg:col-span-6 xl:col-span-4" title="Course Overview" courses={d.topCourses} basePath="/admin" />
            <PerformanceCard
              className="lg:col-span-12 xl:col-span-8"
              data={performance.data ?? d.performance.map((p) => ({ label: p.label, value: p.score }))}
              range={range}
            />
            <Card className="p-5 lg:col-span-12">
              <CardHeader title="Recent Activity" icon={<Activity />} />
              {d.recentActivity.length === 0 ? (
                <EmptyState icon={<Activity />} title="No activity yet" />
              ) : (
                <ul className="mt-3 grid grid-cols-1 gap-x-6 divide-y divide-line/70 md:grid-cols-2 md:divide-y-0">
                  {d.recentActivity.slice(0, 10).map((a, i) => (
                    <li key={a.id} className={cn("flex items-center justify-between gap-3 py-2.5 text-[13px]", i > 1 && "md:border-t md:border-line/70")}>
                      <span className="min-w-0 truncate">
                        <b className="font-semibold text-ink">{a.actor}</b> <span className="text-ink-soft">· {describeAction(a.action)}</span>
                      </span>
                      <span className="shrink-0 text-[11px] text-muted">{relativeTime(a.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </>
      )}
    </QueryState>
  );
}
