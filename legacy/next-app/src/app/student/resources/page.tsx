import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { ResourcesView } from "@/components/resources/resources-view";
import { requireRole } from "@/lib/auth";
import { getStudentCourses } from "@/lib/data/student";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Resources" };

export default async function StudentResources({ searchParams }: { searchParams: Promise<{ course?: string; q?: string }> }) {
  const user = await requireRole("student");
  const { course, q } = await searchParams;
  const supabase = await createClient();
  const courses = await getStudentCourses(supabase, user.id);
  return (
    <>
      <PageHeader title="Resources" subtitle="Notes, slides and materials from your courses" backHref="/student/dashboard" />
      <ResourcesView
        supabase={supabase}
        role="student"
        timeZone={user.timeZone}
        courses={courses.map((c) => ({ id: c.id, title: c.title }))}
        courseId={course}
        query={q}
      />
    </>
  );
}
