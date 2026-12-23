import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { ResourcesView } from "@/components/resources/resources-view";
import { requireRole } from "@/lib/auth";
import { getManagedCourses } from "@/lib/data/staff";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Resources" };

export default async function Page({ searchParams }: { searchParams: Promise<{ course?: string; q?: string }> }) {
  const user = await requireRole("teacher");
  const { course, q } = await searchParams;
  const supabase = await createClient();
  const courses = await getManagedCourses(supabase, { teacherId: user.id });
  return (
    <>
      <PageHeader title="Resources" subtitle="Share notes, slides and files with your students" backHref="/teacher/dashboard" />
      <ResourcesView supabase={supabase} role="teacher" timeZone={user.timeZone} courses={courses.map((c) => ({ id: c.id, title: c.title }))} courseId={course} query={q} />
    </>
  );
}
