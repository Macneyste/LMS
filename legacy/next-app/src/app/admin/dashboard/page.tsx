import type { Metadata } from "next";
import { BookOpen, CheckCircle2, GraduationCap, Users } from "lucide-react";
import { RecentEnrollmentsCard, type RecentEnrollment } from "@/components/admin/recent-enrollments-card";
import { GreetingHeader } from "@/components/dashboard/greeting-header";
import { LearningProgressCard } from "@/components/dashboard/learning-progress-card";
import { MobileGreeting } from "@/components/dashboard/mobile-greeting";
import { PerformanceCard } from "@/components/dashboard/performance-card";
import { ScheduleCard } from "@/components/dashboard/schedule-card";
import { StatCard } from "@/components/dashboard/stat-card";
import { CourseCompletionCard } from "@/components/staff/course-completion-card";
import { requireRole } from "@/lib/auth";
import {
  getAttendanceSummary,
  getLearningSnapshot,
  getPerformanceSeries,
  getTodaysClasses,
  parsePerformanceRange,
  parseSnapshotPeriod,
} from "@/lib/data/common";
import { getManagedCourses } from "@/lib/data/staff";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Dashboard" };

export default async function AdminDashboard({ searchParams }: { searchParams: Promise<{ progress?: string; performance?: string }> }) {
  const user = await requireRole("admin");
  const params = await searchParams;
  const period = parseSnapshotPeriod(params.progress);
  const range = parsePerformanceRange(params.performance);
  const tz = user.timeZone;
  const supabase = await createClient();
  const count = (role: string) => supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", role).eq("status", "active");

  const [{ count: students }, { count: teachers }, courses, today, attendance, snapshot, performance, { data: recent }] = await Promise.all([
    count("student"),
    count("teacher"),
    getManagedCourses(supabase),
    getTodaysClasses(supabase, tz),
    getAttendanceSummary(supabase, { fromDays: 30, timeZone: tz }),
    getLearningSnapshot(supabase, period),
    getPerformanceSeries(supabase, range, tz),
    supabase
      .from("enrollments")
      .select("id, created_at, student:profiles!enrollments_student_id_fkey(id, full_name, avatar_url), course:courses(title, code)")
      .order("created_at", { ascending: false })
      .limit(5),
  ]);
  const name = user.profile.full_name || user.email;
  const activeCourses = courses.filter((c) => c.status === "active");

  return (
    <>
      <MobileGreeting name={name} avatarUrl={user.profile.avatar_url} tagline="Institution overview" profileHref="/admin/settings" />
      <GreetingHeader name={name} timeZone={tz} tagline="Here's an overview of your institution today." />
      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Total Students" value={students ?? 0} hint="Active accounts" icon={<GraduationCap />} tone="blue" href="/admin/students" />
        <StatCard label="Teachers" value={teachers ?? 0} hint="Active accounts" icon={<Users />} tone="purple" href="/admin/teachers" />
        <StatCard label="Courses" value={activeCourses.length} hint="Published" icon={<BookOpen />} tone="orange" href="/admin/courses" />
        <StatCard label="Attendance Rate" value={`${attendance.rate}%`} hint="Last 30 days" icon={<CheckCircle2 />} tone="green" href="/admin/attendance" />
      </section>
      <div className="mt-5 grid gap-5 lg:grid-cols-12">
        <ScheduleCard
          className="lg:col-span-7 xl:col-span-5"
          title="Today's Schedule"
          items={today}
          timeZone={tz}
          viewAllHref="/admin/calendar"
          itemHref={(item) => `/admin/live-classes/${item.id}`}
        />
        <LearningProgressCard className="lg:col-span-5 xl:col-span-4" title="Learning Progress" snapshot={snapshot} period={period} href="/admin/reports" />
        <RecentEnrollmentsCard className="lg:col-span-6 xl:col-span-3" items={(recent ?? []) as unknown as RecentEnrollment[]} />
        <CourseCompletionCard className="lg:col-span-6 xl:col-span-4" title="Course Overview" courses={activeCourses} basePath="/admin" />
        <PerformanceCard className="lg:col-span-12 xl:col-span-8" title="Performance Overview" data={performance} range={range} />
      </div>
    </>
  );
}
