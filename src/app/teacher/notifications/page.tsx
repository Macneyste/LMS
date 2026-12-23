import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { NotificationsView } from "@/components/notifications/notifications-view";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Notifications" };

export default async function Page({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  const user = await requireRole("teacher");
  const { filter } = await searchParams;
  const supabase = await createClient();
  return (
    <>
      <PageHeader title="Notifications" subtitle="Submissions, messages and class updates" backHref="/teacher/dashboard" />
      <NotificationsView supabase={supabase} userId={user.id} role="teacher" timeZone={user.timeZone} filter={filter} />
    </>
  );
}
