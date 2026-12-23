import type { SupabaseClient } from "@supabase/supabase-js";
import { Megaphone } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import type { SessionUser } from "@/lib/auth";
import { formatDateTime } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { AnnouncementForm } from "./announcement-form";
import { DeleteAnnouncementButton } from "./delete-announcement-button";

type Row = {
  id: string;
  title: string;
  content: string;
  created_at: string;
  author_id: string | null;
  course: { title: string; code: string } | null;
  author: { full_name: string; avatar_url: string | null } | null;
};

/** Announcements feed; teachers and admins also get a composer. */
export async function AnnouncementsPanel({
  supabase,
  user,
  courses,
}: {
  supabase: SupabaseClient;
  user: SessionUser;
  courses: { id: string; title: string }[];
}) {
  const role = user.profile.role;
  const canPost = role !== "student";
  const { data } = await supabase
    .from("announcements")
    .select("id, title, content, created_at, author_id, course:courses(title, code), author:profiles!announcements_author_id_fkey(full_name, avatar_url)")
    .order("created_at", { ascending: false })
    .limit(60);
  const rows = (data ?? []) as unknown as Row[];
  return (
    <div className={cn("grid gap-5", canPost && "lg:grid-cols-3")}>
      <div className={cn("space-y-3", canPost && "lg:col-span-2")}>
        {rows.length === 0 ? (
          <EmptyState icon={<Megaphone />} title="No announcements yet" />
        ) : (
          rows.map((a) => (
            <article key={a.id} className="rounded-2xl border border-line/70 bg-card p-4 shadow-card sm:p-5">
              <div className="flex items-start gap-3">
                <Avatar name={a.author?.full_name ?? "Learnova"} src={a.author?.avatar_url} size={40} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-ink">{a.title}</h3>
                    <Badge tone={a.course ? "blue" : "purple"}>{a.course ? a.course.code : "Everyone"}</Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-muted">
                    {a.author?.full_name ?? "Administrator"} · {formatDateTime(a.created_at, user.timeZone)}
                  </p>
                </div>
                {canPost && (role === "admin" || a.author_id === user.id) ? <DeleteAnnouncementButton id={a.id} /> : null}
              </div>
              <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-ink-soft">{a.content}</p>
            </article>
          ))
        )}
      </div>
      {canPost ? (
        <Card className="h-fit p-5">
          <CardHeader title="New Announcement" />
          <div className="mt-4">
            {courses.length || role === "admin" ? (
              <AnnouncementForm courses={courses} allowPlatform={role === "admin"} />
            ) : (
              <p className="text-sm text-muted">You need an assigned course to post announcements.</p>
            )}
          </div>
        </Card>
      ) : null}
    </div>
  );
}
