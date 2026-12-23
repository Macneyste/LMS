import type { Metadata } from "next";
import { BookOpen } from "lucide-react";
import { CourseCard } from "@/components/courses/course-card";
import { PageHeader } from "@/components/layout/page-header";
import { CourseRow } from "@/components/student/course-row";
import { EmptyState } from "@/components/ui/empty-state";
import { TabLinks } from "@/components/ui/tabs";
import { requireRole } from "@/lib/auth";
import { getStudentCourses } from "@/lib/data/student";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "My Courses" };

export default async function MyCoursesPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requireRole("student");
  const { tab = "active" } = await searchParams;
  const supabase = await createClient();
  const courses = await getStudentCourses(supabase, user.id);
  const active = courses.filter((c) => c.enrollmentStatus === "active");
  const completed = courses.filter((c) => c.enrollmentStatus === "completed");
  const list = tab === "completed" ? completed : active;

  return (
    <>
      <PageHeader title="My Courses" subtitle={`${courses.length} courses enrolled`} backHref="/student/dashboard" />
      <TabLinks
        className="mb-5"
        tabs={[
          { label: "In Progress", href: "/student/courses?tab=active", active: tab !== "completed", count: active.length },
          { label: "Completed", href: "/student/courses?tab=completed", active: tab === "completed", count: completed.length },
        ]}
      />
      {list.length === 0 ? (
        <EmptyState icon={<BookOpen />} title="No courses here yet" />
      ) : (
        <>
          <div className="space-y-3 md:hidden">
            {list.map((c) => (
              <CourseRow
                key={c.id}
                href={`/student/courses/${c.id}`}
                title={c.title}
                teacher={c.teachers[0]?.full_name}
                progress={c.progress}
                color={c.color}
                icon={c.icon}
              />
            ))}
          </div>
          <div className="hidden gap-5 md:grid md:grid-cols-2 xl:grid-cols-3">
            {list.map((c) => (
              <CourseCard
                key={c.id}
                href={`/student/courses/${c.id}`}
                title={c.title}
                code={c.code}
                description={c.description}
                color={c.color}
                icon={c.icon}
                progress={c.progress}
                meta={`${c.completedLessons}/${c.totalLessons} lessons`}
                teacherName={c.teachers[0]?.full_name}
                teacherAvatar={c.teachers[0]?.avatar_url}
              />
            ))}
          </div>
        </>
      )}
    </>
  );
}
