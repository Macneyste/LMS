import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { MessagesView } from "@/components/messages/messages-view";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Messages" };

export default async function StudentMessages() {
  const user = await requireRole("student");
  const supabase = await createClient();
  return (
    <>
      <PageHeader title="Messages" subtitle="Chat with your teachers" backHref="/student/dashboard" />
      <MessagesView supabase={supabase} user={user} />
    </>
  );
}
