import Link from "next/link";
import { Award, Download } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Avatar } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { requireRole } from "@/lib/auth";
import { getGradebook } from "@/lib/data/gradebook";
import { getManagedCourses } from "@/lib/data/staff";
import { formatShortDate } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

function cellTone(pct: number) {
  return pct >= 85 ? "text-success-600" : pct >= 60 ? "text-ink" : "text-danger";
}

export async function StaffGradesPage({ role, course }: { role: "teacher" | "admin"; course?: string }) {
  const user = await requireRole(role);
  const supabase = await createClient();
  const courses = await getManagedCourses(supabase, role === "teacher" ? { teacherId: user.id } : {});
  const selected = courses.find((c) => c.id === course) ?? courses[0];
  const base = `/${role}/grades`;
  if (!selected) {
    return (
      <>
        <PageHeader title="Gradebook" backHref={`/${role}/dashboard`} />
        <EmptyState icon={<Award />} title="No courses yet" />
      </>
    );
  }
  const book = await getGradebook(supabase, selected.id);
  const graded = book.students.filter((s) => s.average != null);
  const classAverage = graded.length ? Math.round((graded.reduce((sum, s) => sum + (s.average ?? 0), 0) / graded.length) * 10) / 10 : null;

  return (
    <>
      <PageHeader
        title="Gradebook"
        subtitle="Marks for every assignment, calculated from graded submissions"
        backHref={`/${role}/dashboard`}
        action={
          <a href={`/api/export/gradebook?course=${selected.id}`} className="inline-flex h-9 items-center gap-2 rounded-[10px] border border-line bg-card px-3.5 text-[13px] font-semibold text-ink hover:bg-primary-50">
            <Download className="h-4 w-4" /> Export CSV
          </a>
        }
      />
      <div className="scrollbar-none -mx-1 mb-5 flex gap-2 overflow-x-auto px-1">
        {courses.map((c) => (
          <Link
            key={c.id}
            href={`${base}?course=${c.id}`}
            scroll={false}
            className={cn(
              "shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold",
              selected.id === c.id ? "bg-primary text-white" : "border border-line bg-card text-ink-soft hover:border-primary/40",
            )}
          >
            {c.title}
          </Link>
        ))}
      </div>
      <div className="mb-5 grid grid-cols-3 gap-3 sm:max-w-xl">
        {[
          { label: "Students", value: book.students.length },
          { label: "Assignments", value: book.assignments.length },
          { label: "Class average", value: classAverage == null ? "—" : `${classAverage}%` },
        ].map((s) => (
          <Card key={s.label} className="p-4">
            <p className="text-xl font-bold text-ink">{s.value}</p>
            <p className="text-xs text-muted">{s.label}</p>
          </Card>
        ))}
      </div>
      {book.students.length === 0 ? (
        <EmptyState icon={<Award />} title="No students enrolled" />
      ) : (
        <div className="overflow-x-auto rounded-card border border-line/70 bg-card shadow-card">
          <table className="w-full min-w-max border-collapse text-sm">
            <thead>
              <tr className="border-b border-line bg-background/60 text-left text-[11px] font-semibold uppercase tracking-wide text-muted">
                <th className="sticky left-0 z-10 bg-background px-4 py-3">Student</th>
                {book.assignments.map((a) => (
                  <th key={a.id} className="max-w-[140px] px-3 py-3 font-semibold">
                    <Link href={`/${role}/assignments/${a.id}`} className="line-clamp-2 normal-case tracking-normal text-ink hover:text-primary" title={a.title}>
                      {a.title}
                    </Link>
                    <span className="mt-0.5 block font-medium normal-case tracking-normal text-muted">
                      {formatShortDate(a.due_date, user.timeZone)} · /{a.total_marks}
                    </span>
                  </th>
                ))}
                <th className="px-4 py-3 text-right">Average</th>
                <th className="px-4 py-3 text-right">Grade</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {book.students.map((s) => (
                <tr key={s.id} className="hover:bg-primary-50/40">
                  <td className="sticky left-0 z-10 bg-card px-4 py-2.5">
                    <Link href={`/${role}/students/${s.id}`} className="flex items-center gap-2.5">
                      <Avatar name={s.full_name} src={s.avatar_url} size={30} />
                      <span className="whitespace-nowrap font-medium text-ink hover:text-primary">{s.full_name}</span>
                    </Link>
                  </td>
                  {book.assignments.map((a) => {
                    const cell = s.cells[a.id];
                    let content: React.ReactNode = <span className="text-muted-light">—</span>;
                    if (cell?.marks != null) {
                      const pct = (cell.marks / a.total_marks) * 100;
                      content = <span className={cn("font-semibold", cellTone(pct))}>{cell.marks}</span>;
                    } else if (cell?.status === "submitted") {
                      content = <span className="rounded-full bg-info-light px-2 py-0.5 text-[10px] font-semibold text-info">Review</span>;
                    } else if (cell?.status === "in_progress") {
                      content = <span className="text-[11px] text-warning-600">Draft</span>;
                    }
                    return (
                      <td key={a.id} className="px-3 py-2.5 text-center">
                        {cell ? (
                          <Link href={`/${role}/assignments/${a.id}?submission=${cell.submissionId}`} className="inline-block min-w-8 rounded px-1 hover:bg-primary-50">
                            {content}
                          </Link>
                        ) : (
                          content
                        )}
                      </td>
                    );
                  })}
                  <td className="px-4 py-2.5 text-right font-semibold text-ink">{s.average == null ? "—" : `${s.average}%`}</td>
                  <td className="px-4 py-2.5 text-right font-bold text-primary">{s.letter ? `${s.letter} · ${s.points?.toFixed(1)}` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
