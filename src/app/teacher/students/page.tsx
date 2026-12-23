import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { StudentRoster, type RosterStudent } from "@/components/students/student-roster";
import { Input } from "@/components/ui/form";
import { requireRole } from "@/lib/auth";
import { getManagedCourses, getStudentOverview } from "@/lib/data/staff";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Students" };

export default async function TeacherStudents({ searchParams }: { searchParams: Promise<{ course?: string; q?: string }> }) {
  const user = await requireRole("teacher");
  const { course, q } = await searchParams;
  const supabase = await createClient();
  const courses = await getManagedCourses(supabase, { teacherId: user.id });
  const selected = courses.some((c) => c.id === course) ? course : undefined;
  const scope = selected ? [selected] : courses.map((c) => c.id);
  const [{ data }, overview] = await Promise.all([
    supabase
      .from("enrollments")
      .select("course_id, student:profiles!enrollments_student_id_fkey(id, full_name, email, avatar_url, status)")
      .in("course_id", scope.length ? scope : ["00000000-0000-0000-0000-000000000000"])
      .in("status", ["active", "completed"]),
    getStudentOverview(supabase, selected),
  ]);
  const codes = new Map(courses.map((c) => [c.id, c.code]));
  const map = new Map<string, RosterStudent>();
  type Row = { course_id: string; student: { id: string; full_name: string; email: string; avatar_url: string | null; status: string } | null };
  for (const row of (data ?? []) as unknown as Row[]) {
    if (!row.student) continue;
    const entry = map.get(row.student.id) ?? { ...row.student, codes: [], overview: overview.get(row.student.id) };
    entry.codes.push(codes.get(row.course_id) ?? "");
    map.set(row.student.id, entry);
  }
  const term = q?.trim().toLowerCase();
  const students = [...map.values()]
    .filter((s) => !term || `${s.full_name} ${s.email}`.toLowerCase().includes(term))
    .sort((a, b) => a.full_name.localeCompare(b.full_name));

  return (
    <>
      <PageHeader title="Students" subtitle={`${map.size} students across your courses`} backHref="/teacher/dashboard" />
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="scrollbar-none -mx-1 flex flex-1 gap-2 overflow-x-auto px-1">
          {[{ id: undefined, code: "All" }, ...courses.map((c) => ({ id: c.id, code: c.code }))].map((c) => (
            <Link
              key={c.id ?? "all"}
              href={`/teacher/students${c.id ? `?course=${c.id}` : ""}`}
              scroll={false}
              className={cn(
                "shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold",
                selected === c.id ? "bg-primary text-white" : "border border-line bg-card text-ink-soft hover:border-primary/40",
              )}
            >
              {c.code}
            </Link>
          ))}
        </div>
        <form action="/teacher/students" className="sm:w-64">
          {selected ? <input type="hidden" name="course" value={selected} /> : null}
          <Input name="q" defaultValue={q} placeholder="Search students…" aria-label="Search students" className="h-10" />
        </form>
      </div>
      <StudentRoster students={students} hrefFor={(id) => `/teacher/students/${id}`} />
    </>
  );
}
