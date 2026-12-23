import type { Metadata } from "next";
import { CourseForm } from "@/components/admin/course-form";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "New Course" };

export default async function NewCourse() {
  await requireRole("admin");
  const supabase = await createClient();
  const { data: teachers } = await supabase.from("profiles").select("id, full_name").eq("role", "teacher").eq("status", "active").order("full_name");
  return (
    <>
      <PageHeader title="New Course" backHref="/admin/courses" />
      <Card className="max-w-3xl p-5 sm:p-6">
        <CourseForm
          teachers={teachers ?? []}
          cancelHref="/admin/courses"
          defaults={{ title: "", code: "", description: "", color: "purple", icon: "book", status: "draft" }}
        />
      </Card>
    </>
  );
}
