import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, CalendarDays, CheckCircle2, ClipboardList } from "lucide-react";
import { GreetingHeader } from "@/components/dashboard/greeting-header";
import { LearningProgressCard } from "@/components/dashboard/learning-progress-card";
import { PerformanceCard } from "@/components/dashboard/performance-card";
import { ScheduleCard } from "@/components/dashboard/schedule-card";
import { StatCard } from "@/components/dashboard/stat-card";
import { StreakCard } from "@/components/dashboard/streak-card";
import { StudyGoalsCard } from "@/components/dashboard/study-goals-card";
import { ContinueLearningCard } from "@/components/student/continue-learning-card";
import { CourseRow } from "@/components/student/course-row";
import { Avatar } from "@/components/ui/avatar";
import { ViewAllLink } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { requireRole } from "@/lib/auth";
import {
  getAttendanceSummary,
  getLearningSnapshot,
  getPerformanceSeries,
  getTodaysClasses,
  parsePerformanceRange,
  parseSnapshotPeriod,
} from "@/lib/data/common";
import {
  dueWithinDays,
  getActiveGoals,
  getContinueLearning,
  getPendingAssignments,
  getStreak,
  getStudentCourses,
} from "@/lib/data/student";
import { createClient } from "@/lib/supabase/server";
import { firstName } from "@/lib/utils";

export const metadata: Metadata = { title: "Dashboard" };

export default async function StudentDashboard({
  searchParams,
}: {
  searchParams: Promise<{ progress?: string; performance?: string }>;
}) {
  const user = await requireRole("student");
  const params = await searchParams;
  const period = parseSnapshotPeriod(params.progress);
  const range = parsePerformanceRange(params.performance);
  const supabase = await createClient();
  const tz = user.timeZone;

  const courses = await getStudentCourses(supabase, user.id);
  const activeCourses = courses.filter((c) => c.enrollmentStatus === "active");
  const activeIds = activeCourses.map((c) => c.id);

  const [today, pending, attendance, snapshot, goals, streak, performance, continueLearning] = await Promise.all([
    getTodaysClasses(supabase, tz, { courseIds: courses.map((c) => c.id) }),
    getPendingAssignments(supabase, user.id, activeIds),
    getAttendanceSummary(supabase, { fromDays: 30, studentId: user.id, timeZone: tz }),
    getLearningSnapshot(supabase, period, { studentId: user.id }),
    getActiveGoals(supabase, user.id),
    getStreak(supabase, user.id, tz),
    getPerformanceSeries(supabase, range, tz, { studentId: user.id }),
    getContinueLearning(supabase, user.id),
  ]);

  const dueSoon = pending.filter((a) => dueWithinDays(a.due_date, 7, tz)).length;
  const name = user.profile.full_name || user.email;

  return (
    <>
      {/* ---------------- Mobile Home ---------------- */}
      <div className="md:hidden">
        <header className="mb-6 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="truncate text-[22px] font-bold tracking-tight text-ink">
              Hi, {firstName(name)} <span aria-hidden>👋</span>
            </h1>
            <p className="mt-0.5 text-sm text-muted">Let&apos;s continue learning!</p>
          </div>
          <Link href="/student/settings" aria-label="Profile">
            <Avatar name={name} src={user.profile.avatar_url} size={46} ring />
          </Link>
        </header>

        <ContinueLearningCard item={continueLearning} />

        <section className="mt-7">
          <div className="mb-3.5 flex items-center justify-between">
            <h2 className="text-base font-semibold text-ink">My Courses</h2>
            <ViewAllLink href="/student/courses" />
          </div>
          {activeCourses.length === 0 ? (
            <EmptyState icon={<BookOpen />} title="No courses yet" description="Your enrolled courses will appear here." />
          ) : (
            <div className="space-y-3">
              {activeCourses.slice(0, 4).map((course) => (
                <CourseRow
                  key={course.id}
                  href={`/student/courses/${course.id}`}
                  title={course.title}
                  teacher={course.teachers[0]?.full_name}
                  progress={course.progress}
                  color={course.color}
                  icon={course.icon}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      {/* ---------------- Desktop dashboard ---------------- */}
      <div className="hidden md:block">
        <GreetingHeader name={name} timeZone={tz} tagline="Let's make today productive!" />

        <section aria-label="Overview" className="grid grid-cols-2 gap-5 xl:grid-cols-4">
          <StatCard
            label="Courses Enrolled"
            value={courses.length}
            hint="Total Courses"
            icon={<BookOpen />}
            tone="blue"
            href="/student/courses"
          />
          <StatCard
            label="Classes Today"
            value={today.length}
            hint="Upcoming"
            icon={<CalendarDays />}
            tone="purple"
            href="/student/live-classes"
          />
          <StatCard
            label="Assignments Due"
            value={dueSoon}
            hint="Pending"
            icon={<ClipboardList />}
            tone="orange"
            href="/student/assignments"
          />
          <StatCard
            label="Attendance"
            value={`${attendance.rate}%`}
            hint="This Month"
            icon={<CheckCircle2 />}
            tone="green"
            href="/student/attendance"
          />
        </section>

        <div className="mt-5 grid gap-5 lg:grid-cols-12">
          <ScheduleCard
            className="lg:col-span-7 xl:col-span-5"
            items={today}
            timeZone={tz}
            viewAllHref="/student/calendar"
            itemHref={(item) => `/student/live-classes/${item.id}`}
          />
          <LearningProgressCard
            className="lg:col-span-5 xl:col-span-4"
            snapshot={snapshot}
            period={period}
            href="/student/progress"
          />
          <StudyGoalsCard className="lg:col-span-5 xl:col-span-3" goals={goals} timeZone={tz} />
          <StreakCard className="min-h-[300px] lg:col-span-7 xl:col-span-4" days={streak.current} />
          <PerformanceCard className="lg:col-span-12 xl:col-span-8" data={performance} range={range} />
        </div>
      </div>
    </>
  );
}
