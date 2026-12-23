import type { Metadata } from "next";
import { UserForm } from "@/components/admin/user-form";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Add Teacher" };

export default async function NewTeacher() {
  await requireRole("admin");
  const supabase = await createClient();
  const { data } = await supabase.from("courses").select("id, title, code").neq("status", "archived").order("title");
  return (
    <>
      <PageHeader title="Add Teacher" subtitle="Create a teacher account" backHref="/admin/teachers" />
      <Card className="max-w-3xl p-5 sm:p-6">
        <UserForm role="teacher" courses={data ?? []} cancelHref="/admin/teachers" />
      </Card>
    </>
  );
}
