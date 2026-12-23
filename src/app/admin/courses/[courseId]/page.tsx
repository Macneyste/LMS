import type { Metadata } from "next";
import { CourseStatusActions } from "@/components/admin/course-status-actions";
import { TeachingPanel } from "@/components/admin/teaching-panel";
import { CourseManagePage } from "@/components/course-admin/course-pages";
import { createClient } from "@/lib/supabase/server";
import { getTeachersByCourse } from "@/lib/data/common";
import type { CourseStatus } from "@/lib/types";

export const metadata: Metadata = { title: "Course" };

export default async function AdminCourse({
  params,
  searchParams,
}: {
  params: Promise<{ courseId: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const [{ courseId }, { tab }] = await Promise.all([params, searchParams]);
  const supabase = await createClient();
  const valid = /^[0-9a-f-]{36}$/i.test(courseId);
  const [{ data: course }, teachers, { data: allTeachers }] = await Promise.all([
    valid ? supabase.from("courses").select("status").eq("id", courseId).maybeSingle() : Promise.resolve({ data: null }),
    getTeachersByCourse(supabase, valid ? [courseId] : []),
    supabase.from("profiles").select("id, full_name").eq("role", "teacher").eq("status", "active").order("full_name"),
  ]);
  return (
    <CourseManagePage
      role="admin"
      courseId={courseId}
      tab={tab}
      actions={course ? <CourseStatusActions id={courseId} status={course.status as CourseStatus} /> : null}
      aside={
        <TeachingPanel
          mode="course"
          ownerId={courseId}
          title="Teachers"
          assigned={(teachers.get(courseId) ?? []).map((t) => ({ id: t.id, label: t.full_name, avatar: t.avatar_url, href: `/admin/teachers/${t.id}` }))}
          options={(allTeachers ?? []).map((t) => ({ id: t.id, label: t.full_name }))}
        />
      }
    />
  );
}
