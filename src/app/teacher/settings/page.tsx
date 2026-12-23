import type { Metadata } from "next";
import { SettingsOverview } from "@/components/settings/settings-overview";
import { requireRole } from "@/lib/auth";
import { getManagedCourses } from "@/lib/data/staff";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Profile" };

export default async function Page() {
  const user = await requireRole("teacher");
  const supabase = await createClient();
  const courses = await getManagedCourses(supabase, { teacherId: user.id });
  const { count: classes } = await supabase.from("live_classes").select("id", { count: "exact", head: true }).eq("teacher_id", user.id).eq("status", "completed");
  return (
    <SettingsOverview
      user={user}
      stats={[
        { label: "Courses", value: courses.length },
        { label: "Students", value: courses.reduce((s, c) => s + c.students, 0) },
        { label: "Classes Taught", value: classes ?? 0 },
      ]}
    />
  );
}
