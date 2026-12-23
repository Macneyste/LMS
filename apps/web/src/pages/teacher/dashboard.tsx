import { useQuery } from "@tanstack/react-query";
import { BookOpen, CalendarDays, CheckCircle2, ClipboardList } from "lucide-react";
import { GreetingHeader } from "@/components/dashboard/greeting-header";
import { MobileGreeting } from "@/components/dashboard/mobile-greeting";
import { PerformanceCard } from "@/components/dashboard/performance-card";
import { usePeriod } from "@/components/dashboard/period-select";
import { ScheduleCard } from "@/components/dashboard/schedule-card";
import { StatCard } from "@/components/dashboard/stat-card";
import { useShell } from "@/components/layout/shell-context";
import { CourseCompletionCard } from "@/components/staff/course-completion-card";
import { DeadlinesCard } from "@/components/staff/deadlines-card";
import { PendingSubmissionsCard } from "@/components/staff/pending-submissions-card";
import { QueryState } from "@/components/ui/query-state";
import { api } from "@/lib/api";
import { performanceRanges, type PerformanceRange } from "@/lib/types";
import { usePerformance } from "../student/dashboard";

export function TeacherDashboardPage() {
  const { user } = useShell();
  const dashboard = useQuery({ queryKey: ["dashboard", "teacher"], queryFn: api.dashboard.teacher });
  const range = usePeriod<PerformanceRange>("performance", performanceRanges);
  const performance = usePerformance(range);

  return (
    <QueryState query={dashboard}>
      {(d) => (
        <>
          <MobileGreeting name={user.name} avatarUrl={user.avatarUrl} tagline="Here's your teaching day" profileHref="/teacher/settings" />
          <div className="hidden md:block">
            <GreetingHeader name={user.name} timeZone={user.timeZone} tagline="Here's what's happening in your classes today." />
          </div>
          <section aria-label="Overview" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <StatCard label="Assigned Courses" value={d.stats.courses} hint={`${d.stats.students} students`} icon={<BookOpen />} tone="blue" href="/teacher/courses" />
            <StatCard label="Classes Today" value={d.stats.todayClasses} hint={`${d.stats.upcomingClasses} upcoming`} icon={<CalendarDays />} tone="purple" href="/teacher/live-classes" />
            <StatCard label="Pending Submissions" value={d.stats.pendingGrading} hint="To review" icon={<ClipboardList />} tone="orange" href="/teacher/assignments?tab=review" />
            <StatCard
              label="Attendance Rate"
              value={d.stats.attendanceRate == null ? "—" : `${d.stats.attendanceRate}%`}
              hint="Last 30 days"
              icon={<CheckCircle2 />}
              tone="green"
              href="/teacher/attendance"
            />
          </section>
          <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
            <ScheduleCard
              className="lg:col-span-7 xl:col-span-5"
              items={d.todayClasses}
              timeZone={user.timeZone}
              viewAllHref="/teacher/calendar"
              itemHref={(item) => `/teacher/live-classes/${item.id}`}
            />
            <DeadlinesCard className="lg:col-span-5 xl:col-span-4" items={d.deadlines} basePath="/teacher" timeZone={user.timeZone} />
            <PendingSubmissionsCard className="lg:col-span-6 xl:col-span-3" items={d.toGrade} total={d.stats.pendingGrading} basePath="/teacher" />
            <CourseCompletionCard className="lg:col-span-6 xl:col-span-4" courses={d.courses} basePath="/teacher" />
            <PerformanceCard
              className="lg:col-span-12 xl:col-span-8"
              data={performance.data ?? d.performance.map((p) => ({ label: p.label, value: p.score }))}
              range={range}
            />
          </div>
        </>
      )}
    </QueryState>
  );
}
