import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, CalendarDays, CheckCircle2, ClipboardList } from "lucide-react";
import { GreetingHeader } from "@/components/dashboard/greeting-header";
import { LearningProgressCard } from "@/components/dashboard/learning-progress-card";
import { PerformanceCard } from "@/components/dashboard/performance-card";
import { usePeriod } from "@/components/dashboard/period-select";
import { ScheduleCard } from "@/components/dashboard/schedule-card";
import { StatCard } from "@/components/dashboard/stat-card";
import { StreakCard } from "@/components/dashboard/streak-card";
import { StudyGoalsCard } from "@/components/dashboard/study-goals-card";
import { useShell } from "@/components/layout/shell-context";
import { ContinueLearningCard } from "@/components/student/continue-learning-card";
import { CourseRow } from "@/components/student/course-row";
import { Avatar } from "@/components/ui/avatar";
import { ViewAllLink } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { QueryState } from "@/components/ui/query-state";
import { api } from "@/lib/api";
import { monthsFor, performanceRanges, type PerformanceRange } from "@/lib/types";
import { firstName } from "@/lib/utils";

export function usePerformance(range: PerformanceRange, params: { studentId?: string; courseId?: string } = {}) {
  return useQuery({
    queryKey: ["progress", "performance", range, params],
    queryFn: () => api.progress.performance({ months: monthsFor[range], ...params }),
    select: (d) => d.series.map((p) => ({ label: p.label, value: p.score })),
  });
}

export function StudentDashboardPage() {
  const { user } = useShell();
  const dashboard = useQuery({ queryKey: ["dashboard", "student"], queryFn: api.dashboard.student });
  const range = usePeriod<PerformanceRange>("performance", performanceRanges);
  const performance = usePerformance(range);

  const resume = dashboard.data?.courses.find((c) => c.lastLessonId && c.progress < 100) ?? null;
  const lesson = useQuery({
    queryKey: ["lessons", resume?.lastLessonId],
    queryFn: () => api.content.lesson(resume!.lastLessonId!),
    enabled: Boolean(resume?.lastLessonId),
  });

  return (
    <QueryState query={dashboard}>
      {(d) => {
        const dueSoon = d.upcomingAssignments.filter((a) => new Date(a.dueDate).getTime() - Date.now() < 7 * 86_400_000).length;
        return (
          <>
            {/* Mobile Home */}
            <div className="md:hidden">
              <header className="mb-6 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <h1 className="truncate text-[22px] font-bold tracking-tight text-ink">
                    Hi, {firstName(user.name)} <span aria-hidden>👋</span>
                  </h1>
                  <p className="mt-0.5 text-sm text-muted">Let&apos;s continue learning!</p>
                </div>
                <Link to="/student/settings" aria-label="Profile">
                  <Avatar name={user.name} src={user.avatarUrl} size={46} ring />
                </Link>
              </header>

              <ContinueLearningCard
                item={
                  resume && lesson.data
                    ? { lessonId: lesson.data.id, courseTitle: resume.title, lessonTitle: lesson.data.title, progress: resume.progress }
                    : null
                }
              />

              <section className="mt-7">
                <div className="mb-3.5 flex items-center justify-between">
                  <h2 className="text-base font-semibold text-ink">My Courses</h2>
                  <ViewAllLink href="/student/courses" />
                </div>
                {d.courses.length === 0 ? (
                  <EmptyState icon={<BookOpen />} title="No courses yet" description="Your enrolled courses will appear here." />
                ) : (
                  <div className="space-y-3">
                    {d.courses.slice(0, 4).map((course) => (
                      <CourseRow
                        key={course.id}
                        href={`/student/courses/${course.id}`}
                        title={course.title}
                        teacher={course.teacherName}
                        progress={course.progress}
                        color={course.color}
                        icon={course.icon}
                      />
                    ))}
                  </div>
                )}
              </section>
            </div>

            {/* Desktop dashboard */}
            <div className="hidden md:block">
              <GreetingHeader name={user.name} timeZone={user.timeZone} tagline="Let's make today productive!" />

              <section aria-label="Overview" className="grid grid-cols-2 gap-5 xl:grid-cols-4">
                <StatCard label="Courses Enrolled" value={d.courses.length} hint="Total Courses" icon={<BookOpen />} tone="blue" href="/student/courses" />
                <StatCard label="Classes Today" value={d.todayClasses.length} hint="Upcoming" icon={<CalendarDays />} tone="purple" href="/student/live-classes" />
                <StatCard label="Assignments Due" value={dueSoon} hint="Pending" icon={<ClipboardList />} tone="orange" href="/student/assignments" />
                <StatCard
                  label="Attendance"
                  value={d.stats.attendanceRate == null ? "—" : `${d.stats.attendanceRate}%`}
                  hint="This Month"
                  icon={<CheckCircle2 />}
                  tone="green"
                  href="/student/attendance"
                />
              </section>

              <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
                <ScheduleCard
                  className="lg:col-span-7 xl:col-span-5"
                  items={d.todayClasses}
                  timeZone={user.timeZone}
                  viewAllHref="/student/calendar"
                  itemHref={(item) => `/student/live-classes/${item.id}`}
                />
                <LearningProgressCard
                  className="lg:col-span-5 xl:col-span-4"
                  snapshot={{ completed: d.progress.completed, inProgress: d.progress.inProgress, notStarted: d.progress.notStarted, total: d.progress.totalLessons }}
                  href="/student/progress"
                />
                <StudyGoalsCard className="lg:col-span-5 xl:col-span-3" goals={d.goals} />
                <StreakCard className="min-h-[300px] lg:col-span-7 xl:col-span-4" days={d.stats.currentStreak} />
                <PerformanceCard className="lg:col-span-12 xl:col-span-8" data={performance.data ?? d.performance.map((p) => ({ label: p.label, value: p.score }))} range={range} />
              </div>
            </div>
          </>
        );
      }}
    </QueryState>
  );
}
