import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { NotificationsView } from "@/components/notifications/notifications-view";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Notifications" };

export default async function StudentNotifications({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  const user = await requireRole("student");
  const { filter } = await searchParams;
  const supabase = await createClient();
  return (
    <>
      <PageHeader title="Notifications" subtitle="Updates on classes, assignments and grades" backHref="/student/dashboard" />
      <NotificationsView supabase={supabase} userId={user.id} role="student" timeZone={user.timeZone} filter={filter} />
    </>
  );
}
