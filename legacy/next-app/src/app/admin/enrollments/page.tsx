import type { Metadata } from "next";
import Link from "next/link";
import { UserPlus } from "lucide-react";
import { EnrollForm, EnrollmentRowActions } from "@/components/admin/enrollment-controls";
import { PageHeader } from "@/components/layout/page-header";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select } from "@/components/ui/form";
import { requireRole } from "@/lib/auth";
import { formatDate } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import type { EnrollmentStatus } from "@/lib/types";

export const metadata: Metadata = { title: "Enrollments" };

type Row = {
  id: string;
  status: EnrollmentStatus;
  enrollment_date: string;
  student: { id: string; full_name: string; email: string; avatar_url: string | null } | null;
  course: { id: string; title: string; code: string } | null;
};

export default async function AdminEnrollments({ searchParams }: { searchParams: Promise<{ course?: string; status?: string; q?: string }> }) {
  const user = await requireRole("admin");
  const { course, status, q } = await searchParams;
  const supabase = await createClient();
  let query = supabase
    .from("enrollments")
    .select("id, status, enrollment_date, student:profiles!enrollments_student_id_fkey(id, full_name, email, avatar_url), course:courses(id, title, code)")
    .order("created_at", { ascending: false })
    .limit(500);
  if (course && /^[0-9a-f-]{36}$/i.test(course)) query = query.eq("course_id", course);
  if (status === "active" || status === "completed" || status === "dropped") query = query.eq("status", status);
  const [{ data }, { data: students }, { data: courses }] = await Promise.all([
    query,
    supabase.from("profiles").select("id, full_name, email").eq("role", "student").eq("status", "active").order("full_name"),
    supabase.from("courses").select("id, title, code").neq("status", "archived").order("title"),
  ]);
  const term = q?.trim().toLowerCase();
  const rows = ((data ?? []) as unknown as Row[]).filter(
    (r) => !term || `${r.student?.full_name} ${r.student?.email} ${r.course?.title} ${r.course?.code}`.toLowerCase().includes(term),
  );

  return (
    <>
      <PageHeader title="Enrollments" subtitle="Enroll students in courses and manage their status" backHref="/admin/dashboard" />
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <form action="/admin/enrollments" className="mb-4 grid gap-2 sm:grid-cols-[1fr_1fr_140px_auto]">
            <Input name="q" defaultValue={q} placeholder="Search student or course…" aria-label="Search" className="h-10" />
            <Select name="course" defaultValue={course ?? ""} aria-label="Course" className="h-10">
              <option value="">All courses</option>
              {(courses ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </Select>
            <Select name="status" defaultValue={status ?? ""} aria-label="Status" className="h-10">
              <option value="">Any status</option>
              <option value="active">Active</option>
              <option value="completed">Completed</option>
              <option value="dropped">Dropped</option>
            </Select>
            <button type="submit" className="h-10 rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-600">
              Filter
            </button>
          </form>
          {rows.length === 0 ? (
            <EmptyState icon={<UserPlus />} title="No enrollments found" />
          ) : (
            <Card className="divide-y divide-line/70 p-2">
              {rows.map((r) => (
                <div key={r.id} className="flex items-center gap-3 rounded-xl p-3">
                  <Avatar name={r.student?.full_name ?? "Student"} src={r.student?.avatar_url} size={36} />
                  <div className="min-w-0 flex-1">
                    <Link href={`/admin/students/${r.student?.id}`} className="block truncate text-sm font-semibold text-ink hover:text-primary">
                      {r.student?.full_name}
                    </Link>
                    <p className="truncate text-xs text-muted">
                      {r.course?.title} · since {formatDate(`${r.enrollment_date}T12:00:00Z`, "UTC")}
                    </p>
                  </div>
                  <Badge tone={r.status === "active" ? "green" : r.status === "completed" ? "blue" : "gray"} className="hidden sm:inline-flex">
                    {r.status}
                  </Badge>
                  <EnrollmentRowActions id={r.id} status={r.status} />
                </div>
              ))}
            </Card>
          )}
          <p className="mt-3 text-xs text-muted">
            Showing {rows.length} enrollment{rows.length === 1 ? "" : "s"} · times in {user.timeZone.replace(/_/g, " ")}
          </p>
        </div>
        <Card className="h-fit p-5">
          <CardHeader title="Enroll a Student" />
          <div className="mt-4">
            <EnrollForm students={students ?? []} courses={courses ?? []} />
          </div>
        </Card>
      </div>
    </>
  );
}
