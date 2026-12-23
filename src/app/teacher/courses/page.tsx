import type { Metadata } from "next";
import { BookOpen } from "lucide-react";
import { ManagedCourseCard } from "@/components/course-admin/managed-course-card";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { requireRole } from "@/lib/auth";
import { getManagedCourses } from "@/lib/data/staff";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "My Courses" };

export default async function TeacherCourses() {
  const user = await requireRole("teacher");
  const supabase = await createClient();
  const courses = await getManagedCourses(supabase, { teacherId: user.id, includeArchived: true });
  return (
    <>
      <PageHeader title="My Courses" subtitle="Courses assigned to you" backHref="/teacher/dashboard" />
      {courses.length === 0 ? (
        <EmptyState icon={<BookOpen />} title="No courses assigned" description="An administrator will assign courses to you." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {courses.map((c) => (
            <ManagedCourseCard key={c.id} course={c} href={`/teacher/courses/${c.id}`} />
          ))}
        </div>
      )}
    </>
  );
}
