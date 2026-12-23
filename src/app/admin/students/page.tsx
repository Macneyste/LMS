import type { Metadata } from "next";
import { UserPlus } from "lucide-react";
import { PeopleFilters } from "@/components/admin/people-filters";
import { Fab } from "@/components/layout/fab";
import { PageHeader } from "@/components/layout/page-header";
import { StudentRoster, type RosterStudent } from "@/components/students/student-roster";
import { ButtonLink } from "@/components/ui/button";
import { requireRole } from "@/lib/auth";
import { getStudentOverview } from "@/lib/data/staff";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Students" };

export default async function AdminStudents({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  await requireRole("admin");
  const { status: rawStatus, q } = await searchParams;
  const status = rawStatus === "active" || rawStatus === "inactive" ? rawStatus : "all";
  const supabase = await createClient();
  const [{ data: people }, { data: enrolled }, overview] = await Promise.all([
    supabase.from("profiles").select("id, full_name, email, avatar_url, status").eq("role", "student").order("full_name").limit(2000),
    supabase.from("enrollments").select("student_id, course:courses(code)").neq("status", "dropped").limit(10000),
    getStudentOverview(supabase),
  ]);
  const codes = new Map<string, string[]>();
  for (const e of (enrolled ?? []) as unknown as { student_id: string; course: { code: string } | null }[]) {
    if (e.course) codes.set(e.student_id, [...(codes.get(e.student_id) ?? []), e.course.code]);
  }
  const all = (people ?? []) as { id: string; full_name: string; email: string; avatar_url: string | null; status: string }[];
  const term = q?.trim().toLowerCase();
  const students: RosterStudent[] = all
    .filter((p) => status === "all" || p.status === status)
    .filter((p) => !term || `${p.full_name} ${p.email}`.toLowerCase().includes(term))
    .map((p) => ({ ...p, codes: codes.get(p.id) ?? [], overview: overview.get(p.id) }));

  return (
    <>
      <PageHeader
        title="Students"
        subtitle="Manage student accounts and enrollments"
        backHref="/admin/dashboard"
        action={
          <ButtonLink href="/admin/students/new" size="sm">
            <UserPlus className="h-4 w-4" /> Add student
          </ButtonLink>
        }
      />
      <PeopleFilters
        base="/admin/students"
        status={status}
        q={q}
        counts={{ all: all.length, active: all.filter((p) => p.status === "active").length, inactive: all.filter((p) => p.status !== "active").length }}
      />
      <StudentRoster students={students} hrefFor={(id) => `/admin/students/${id}`} />
      <Fab href="/admin/students/new" label="Add student" />
    </>
  );
}
