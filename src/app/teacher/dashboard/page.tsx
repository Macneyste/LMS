import type { Metadata } from "next";
import { BookOpen, CalendarDays, CheckCircle2, ClipboardList } from "lucide-react";
import { GreetingHeader } from "@/components/dashboard/greeting-header";
import { LearningProgressCard } from "@/components/dashboard/learning-progress-card";
import { MobileGreeting } from "@/components/dashboard/mobile-greeting";
import { PerformanceCard } from "@/components/dashboard/performance-card";
import { ScheduleCard } from "@/components/dashboard/schedule-card";
import { StatCard } from "@/components/dashboard/stat-card";
import { CourseCompletionCard } from "@/components/staff/course-completion-card";
import { PendingSubmissionsCard } from "@/components/staff/pending-submissions-card";
import { requireRole } from "@/lib/auth";
import {
  getAttendanceSummary,
  getLearningSnapshot,
  getPerformanceSeries,
  getTodaysClasses,
  parsePerformanceRange,
  parseSnapshotPeriod,
} from "@/lib/data/common";
import { countPendingSubmissions, getManagedCourses, getPendingSubmissions } from "@/lib/data/staff";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Dashboard" };

export default async function TeacherDashboard({ searchParams }: { searchParams: Promise<{ progress?: string; performance?: string }> }) {
  const user = await requireRole("teacher");
  const params = await searchParams;
  const period = parseSnapshotPeriod(params.progress);
  const range = parsePerformanceRange(params.performance);
  const tz = user.timeZone;
  const supabase = await createClient();

  const courses = await getManagedCourses(supabase, { teacherId: user.id });
  const ids = courses.map((c) => c.id);
  const [today, pending, pendingCount, attendance, snapshot, performance] = await Promise.all([
    getTodaysClasses(supabase, tz, { courseIds: ids }),
    getPendingSubmissions(supabase, ids, 5),
    countPendingSubmissions(supabase, ids),
    getAttendanceSummary(supabase, { fromDays: 30, timeZone: tz }),
    getLearningSnapshot(supabase, period),
    getPerformanceSeries(supabase, range, tz),
  ]);
  const name = user.profile.full_name || user.email;

  return (
    <>
      <MobileGreeting name={name} avatarUrl={user.profile.avatar_url} tagline="Here's your teaching day" profileHref="/teacher/settings" />
      <GreetingHeader name={name} timeZone={tz} tagline="Here's what's happening in your classes today." />
      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Assigned Courses" value={courses.length} hint="Active" icon={<BookOpen />} tone="blue" href="/teacher/courses" />
        <StatCard label="Classes Today" value={today.length} hint="Scheduled" icon={<CalendarDays />} tone="purple" href="/teacher/live-classes" />
        <StatCard label="Pending Submissions" value={pendingCount} hint="To review" icon={<ClipboardList />} tone="orange" href="/teacher/assignments?tab=review" />
        <StatCard label="Attendance Rate" value={`${attendance.rate}%`} hint="Last 30 days" icon={<CheckCircle2 />} tone="green" href="/teacher/attendance" />
      </section>
      <div className="mt-5 grid gap-5 lg:grid-cols-12">
        <ScheduleCard
          className="lg:col-span-7 xl:col-span-5"
          title="Today's Schedule"
          items={today}
          timeZone={tz}
          viewAllHref="/teacher/calendar"
          itemHref={(item) => `/teacher/live-classes/${item.id}`}
        />
        <LearningProgressCard className="lg:col-span-5 xl:col-span-4" title="Student Learning Progress" snapshot={snapshot} period={period} href="/teacher/students" />
        <PendingSubmissionsCard className="lg:col-span-6 xl:col-span-3" items={pending} total={pendingCount} basePath="/teacher" />
        <CourseCompletionCard className="lg:col-span-6 xl:col-span-4" courses={courses} basePath="/teacher" />
        <PerformanceCard className="lg:col-span-12 xl:col-span-8" title="Performance Overview" data={performance} range={range} />
      </div>
    </>
  );
}
