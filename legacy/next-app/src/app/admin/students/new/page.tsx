import type { Metadata } from "next";
import { UserForm } from "@/components/admin/user-form";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Add Student" };

export default async function NewStudent() {
  await requireRole("admin");
  const supabase = await createClient();
  const { data } = await supabase.from("courses").select("id, title, code").eq("status", "active").order("title");
  return (
    <>
      <PageHeader title="Add Student" subtitle="Create a student account" backHref="/admin/students" />
      <Card className="max-w-3xl p-5 sm:p-6">
        <UserForm role="student" courses={data ?? []} cancelHref="/admin/students" />
      </Card>
    </>
  );
}
