import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { MessagesView } from "@/components/messages/messages-view";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Messages" };

export default async function StudentConversation({ params }: { params: Promise<{ userId: string }> }) {
  const user = await requireRole("student");
  const { userId } = await params;
  if (userId !== "new" && !/^[0-9a-f-]{36}$/i.test(userId)) notFound();
  const supabase = await createClient();
  return (
    <>
      <PageHeader title={userId === "new" ? "New Message" : "Messages"} subtitle="Chat with your teachers" backHref="/student/messages" />
      <MessagesView supabase={supabase} user={user} activeId={userId} />
    </>
  );
}
