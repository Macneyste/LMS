import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CourseForm } from "@/components/admin/course-form";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Course } from "@/lib/types";

export const metadata: Metadata = { title: "Edit Course" };

export default async function EditCourse({ params }: { params: Promise<{ courseId: string }> }) {
  await requireRole("admin");
  const { courseId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(courseId)) notFound();
  const supabase = await createClient();
  const { data } = await supabase.from("courses").select("*").eq("id", courseId).maybeSingle();
  const course = data as Course | null;
  if (!course) notFound();
  return (
    <>
      <PageHeader title="Edit Course" subtitle={course.title} backHref={`/admin/courses/${course.id}`} />
      <Card className="max-w-3xl p-5 sm:p-6">
        <CourseForm
          cancelHref={`/admin/courses/${course.id}`}
          defaults={{ id: course.id, title: course.title, code: course.code, description: course.description, color: course.color, icon: course.icon, status: course.status }}
        />
      </Card>
    </>
  );
}
