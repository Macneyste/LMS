import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CalendarCheck2, ClipboardList, Mail, MessageSquareText, Users, Video } from "lucide-react";
import { AccountPanel } from "@/components/admin/account-panel";
import { TeachingPanel } from "@/components/admin/teaching-panel";
import { ClassList } from "@/components/classes/class-list";
import { PageHeader } from "@/components/layout/page-header";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { requireRole } from "@/lib/auth";
import { getClassesForTab } from "@/lib/data/classes";
import { countPendingSubmissions, getManagedCourses } from "@/lib/data/staff";
import { formatDate } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import type { Role } from "@/lib/types";

export const metadata: Metadata = { title: "Teacher" };

export default async function AdminTeacher({ params }: { params: Promise<{ teacherId: string }> }) {
  const user = await requireRole("admin");
  const { teacherId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(teacherId)) notFound();
  const supabase = await createClient();
  const { data: profile } = await supabase.from("profiles").select("id, full_name, email, avatar_url, role, status, created_at").eq("id", teacherId).maybeSingle();
  if (!profile || profile.role !== "teacher") notFound();
  const [mine, allCourses, upcoming, { count: taught }] = await Promise.all([
    getManagedCourses(supabase, { teacherId, includeArchived: true }),
    getManagedCourses(supabase, { includeArchived: false }),
    getClassesForTab(supabase, "upcoming", { teacherId, limit: 5 }),
    supabase.from("live_classes").select("id", { count: "exact", head: true }).eq("teacher_id", teacherId).eq("status", "completed"),
  ]);
  const pending = await countPendingSubmissions(supabase, mine.map((c) => c.id));
  const stats = [
    { label: "Courses", value: mine.length, icon: ClipboardList },
    { label: "Enrollments", value: mine.reduce((s, c) => s + c.students, 0), icon: Users },
    { label: "Classes taught", value: taught ?? 0, icon: CalendarCheck2 },
    { label: "To review", value: pending, icon: Video },
  ];

  return (
    <>
      <PageHeader title={profile.full_name} subtitle="Teacher profile" backHref="/admin/teachers" />
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5">
          <Card className="p-6 text-center">
            <Avatar name={profile.full_name} src={profile.avatar_url} size={88} ring className="mx-auto" />
            <h2 className="mt-3 text-lg font-bold text-ink">{profile.full_name}</h2>
            <p className="mt-1 flex items-center justify-center gap-1.5 text-xs text-muted">
              <Mail className="h-3.5 w-3.5" /> {profile.email}
            </p>
            <div className="mt-2 flex justify-center gap-2">
              <Badge tone={profile.status === "active" ? "green" : "red"}>{profile.status === "active" ? "Active" : "Inactive"}</Badge>
              <Badge tone="gray">Joined {formatDate(profile.created_at, user.timeZone)}</Badge>
            </div>
            <ButtonLink href={`/admin/messages/${profile.id}`} variant="secondary" className="mt-5 w-full">
              <MessageSquareText className="h-4 w-4" /> Send message
            </ButtonLink>
          </Card>
          <TeachingPanel
            mode="teacher"
            ownerId={teacherId}
            title="Assigned courses"
            assigned={mine.map((c) => ({ id: c.id, label: c.title, sublabel: `${c.code} · ${c.students} students`, href: `/admin/courses/${c.id}` }))}
            options={allCourses.map((c) => ({ id: c.id, label: `${c.title} (${c.code})` }))}
          />
          <AccountPanel user={{ ...profile, role: profile.role as Role }} isSelf={profile.id === user.id} />
        </div>
        <div className="space-y-5 lg:col-span-2">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {stats.map(({ label, value, icon: Icon }) => (
              <Card key={label} className="p-4">
                <Icon className="h-4 w-4 text-primary" />
                <p className="mt-2 text-xl font-bold text-ink">{value}</p>
                <p className="text-xs text-muted">{label}</p>
              </Card>
            ))}
          </div>
          <Card className="p-5">
            <CardHeader title="Upcoming Classes" />
            <div className="mt-4">
              <ClassList items={upcoming} timeZone={user.timeZone} hrefFor={(item) => `/admin/live-classes/${item.id}`} emptyTitle="No upcoming classes" />
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
