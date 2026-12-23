import { notFound } from "next/navigation";
import { AnnouncementsPanel } from "@/components/announcements/announcements-panel";
import { PageHeader } from "@/components/layout/page-header";
import { TabLinks } from "@/components/ui/tabs";
import { requireRole } from "@/lib/auth";
import { getManagedCourses } from "@/lib/data/staff";
import { createClient } from "@/lib/supabase/server";
import type { Role } from "@/lib/types";
import { MessagesView } from "./messages-view";

const subtitles: Record<Role, string> = {
  student: "Chat with your teachers and read announcements",
  teacher: "Chat with students and post announcements",
  admin: "Chat with anyone and post announcements",
};

/** Messages (+ Announcements tab) page shared by every role. */
export async function MessagesPage({ role, activeId, tab }: { role: Role; activeId?: string; tab?: string }) {
  const user = await requireRole(role);
  if (activeId && activeId !== "new" && !/^[0-9a-f-]{36}$/i.test(activeId)) notFound();
  const supabase = await createClient();
  const base = `/${role}/messages`;
  const showAnnouncements = !activeId && tab === "announcements";
  const { count: unread } = await supabase
    .from("messages")
    .select("id", { count: "exact", head: true })
    .eq("receiver_id", user.id)
    .eq("is_read", false);
  const courses =
    showAnnouncements && role !== "student"
      ? (await getManagedCourses(supabase, role === "teacher" ? { teacherId: user.id } : {})).map((c) => ({ id: c.id, title: c.title }))
      : [];

  return (
    <>
      <PageHeader
        title={activeId === "new" ? "New Message" : showAnnouncements ? "Announcements" : "Messages"}
        subtitle={subtitles[role]}
        backHref={activeId ? base : `/${role}/dashboard`}
      />
      <TabLinks
        className={activeId ? "mb-4 hidden md:inline-flex" : "mb-4"}
        tabs={[
          { label: "Chats", href: base, active: !showAnnouncements, count: unread || undefined },
          { label: "Announcements", href: `${base}?tab=announcements`, active: showAnnouncements },
        ]}
      />
      {showAnnouncements ? (
        <AnnouncementsPanel supabase={supabase} user={user} courses={courses} />
      ) : (
        <MessagesView supabase={supabase} user={user} activeId={activeId} />
      )}
    </>
  );
}
