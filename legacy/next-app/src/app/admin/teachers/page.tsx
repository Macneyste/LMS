import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, UserPlus, Users } from "lucide-react";
import { PeopleFilters } from "@/components/admin/people-filters";
import { Fab } from "@/components/layout/fab";
import { PageHeader } from "@/components/layout/page-header";
import { Avatar } from "@/components/ui/avatar";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { requireRole } from "@/lib/auth";
import { getCourseOverview } from "@/lib/data/staff";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Teachers" };

export default async function AdminTeachers({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  await requireRole("admin");
  const { status: rawStatus, q } = await searchParams;
  const status = rawStatus === "active" || rawStatus === "inactive" ? rawStatus : "all";
  const supabase = await createClient();
  const [{ data: people }, { data: links }, overview] = await Promise.all([
    supabase.from("profiles").select("id, full_name, email, avatar_url, status").eq("role", "teacher").order("full_name"),
    supabase.from("course_teachers").select("teacher_id, course_id, course:courses(code)"),
    getCourseOverview(supabase),
  ]);
  const byTeacher = new Map<string, { codes: string[]; students: number }>();
  for (const l of (links ?? []) as unknown as { teacher_id: string; course_id: string; course: { code: string } | null }[]) {
    const entry = byTeacher.get(l.teacher_id) ?? { codes: [], students: 0 };
    entry.codes.push(l.course?.code ?? "");
    entry.students += overview.get(l.course_id)?.students ?? 0;
    byTeacher.set(l.teacher_id, entry);
  }
  const all = (people ?? []) as { id: string; full_name: string; email: string; avatar_url: string | null; status: string }[];
  const term = q?.trim().toLowerCase();
  const list = all
    .filter((p) => status === "all" || p.status === status)
    .filter((p) => !term || `${p.full_name} ${p.email}`.toLowerCase().includes(term));

  return (
    <>
      <PageHeader
        title="Teachers"
        subtitle="Manage teacher accounts and course assignments"
        backHref="/admin/dashboard"
        action={
          <ButtonLink href="/admin/teachers/new" size="sm">
            <UserPlus className="h-4 w-4" /> Add teacher
          </ButtonLink>
        }
      />
      <PeopleFilters
        base="/admin/teachers"
        status={status}
        q={q}
        counts={{ all: all.length, active: all.filter((p) => p.status === "active").length, inactive: all.filter((p) => p.status !== "active").length }}
      />
      {list.length === 0 ? (
        <EmptyState icon={<Users />} title="No teachers found" />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((t) => {
            const info = byTeacher.get(t.id);
            return (
              <li key={t.id}>
                <Link href={`/admin/teachers/${t.id}`} className="flex flex-col rounded-card border border-line/70 bg-card p-5 shadow-card transition-shadow hover:shadow-pop">
                  <div className="flex items-center gap-3">
                    <Avatar name={t.full_name} src={t.avatar_url} size={48} />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 truncate text-[15px] font-semibold text-ink">
                        {t.full_name}
                        {t.status !== "active" ? <span className="rounded-full bg-danger-light px-1.5 text-[10px] font-semibold text-danger">Inactive</span> : null}
                      </p>
                      <p className="truncate text-xs text-muted">{t.email}</p>
                    </div>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                    <span className="flex items-center gap-1.5 rounded-lg bg-background px-2.5 py-2 text-ink-soft">
                      <BookOpen className="h-3.5 w-3.5 text-primary" /> {info?.codes.length ?? 0} courses
                    </span>
                    <span className="flex items-center gap-1.5 rounded-lg bg-background px-2.5 py-2 text-ink-soft">
                      <Users className="h-3.5 w-3.5 text-primary" /> {info?.students ?? 0} enrollments
                    </span>
                  </div>
                  <p className="mt-3 truncate text-xs text-muted">{info?.codes.join(", ") || "No courses assigned"}</p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <Fab href="/admin/teachers/new" label="Add teacher" />
    </>
  );
}
