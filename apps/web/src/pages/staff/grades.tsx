import type { ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Award, Download, Send } from "lucide-react";
import type { GradeRow } from "@learnova/shared-types";
import { PageHeader } from "@/components/layout/page-header";
import { useShell } from "@/components/layout/shell-context";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageLoader } from "@/components/ui/query-state";
import { API_BASE, api, errorMessage } from "@/lib/api";
import { formatShortDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { useManagedCourses } from "./assignments";

function cellTone(pct: number) {
  return pct >= 85 ? "text-success-600" : pct >= 60 ? "text-ink" : "text-danger";
}

/** Every grade in a course (the list endpoint pages at 100). */
async function allGrades(courseId: string) {
  const rows: GradeRow[] = [];
  for (let page = 1; ; page++) {
    const res = await api.grades.list({ courseId, page, pageSize: 100 });
    rows.push(...res.data);
    if (page >= res.meta.totalPages) return rows;
  }
}

interface StudentRow {
  student: { id: string; fullName: string; avatarUrl: string | null };
}

export function StaffGradesPage() {
  const { user } = useShell();
  const qc = useQueryClient();
  const [params] = useSearchParams();
  const courses = useManagedCourses();
  const list = courses.data ?? [];
  const selected = list.find((c) => c.id === params.get("course")) ?? list[0];
  const courseId = selected?.id;
  const base = `/${user.segment}/grades`;

  const assignments = useQuery({
    queryKey: ["assignments", "gradebook", courseId],
    queryFn: () => api.assignments.list({ courseId, pageSize: 100 }),
    enabled: Boolean(courseId),
    select: (p) => p.data.filter((a) => a.status !== "DRAFT"),
  });
  const students = useQuery({
    queryKey: ["courses", courseId, "students"],
    queryFn: () => api.courses.students(courseId!),
    enabled: Boolean(courseId),
    select: (d) => d as unknown as StudentRow[],
  });
  const grades = useQuery({ queryKey: ["grades", "gradebook", courseId], queryFn: () => allGrades(courseId!), enabled: Boolean(courseId) });
  const review = useQuery({ queryKey: ["submissions", "review", courseId], queryFn: () => api.submissions.list({ courseId, pageSize: 100 }), enabled: Boolean(courseId) });
  const publish = useMutation({
    mutationFn: (ids: string[]) => api.grades.publishMany(ids),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["grades"] }),
  });

  const header = (action?: ReactNode) => (
    <PageHeader title="Gradebook" subtitle="Marks for every assignment, calculated from graded submissions" backHref={`/${user.segment}/dashboard`} action={action} />
  );

  if (courses.isPending) return <PageLoader />;
  if (!selected) {
    return (
      <>
        {header()}
        <EmptyState icon={<Award />} title="No courses yet" />
      </>
    );
  }

  const loading = assignments.isPending || students.isPending || grades.isPending;
  const cols = [...(assignments.data ?? [])].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const cells = new Map((grades.data ?? []).map((g) => [`${g.student.id}:${g.assignment.id}`, g]));
  const waiting = new Map((review.data?.data ?? []).map((s) => [`${s.student.id}:${s.assignment.id}`, s.id]));
  const unpublished = (grades.data ?? []).filter((g) => !g.publishedAt).map((g) => g.id);

  const rows = (students.data ?? []).map(({ student }) => {
    const mine = cols.map((a) => cells.get(`${student.id}:${a.id}`)).filter((g): g is GradeRow => Boolean(g));
    const marks = mine.reduce((t, g) => t + g.marks, 0);
    const max = mine.reduce((t, g) => t + g.assignment.maximumMarks, 0);
    return {
      student,
      average: max ? Math.round((marks / max) * 1000) / 10 : null,
      points: mine.length ? Math.round((mine.reduce((t, g) => t + g.gradePoints, 0) / mine.length) * 10) / 10 : null,
    };
  });
  const graded = rows.filter((r) => r.average != null);
  const classAverage = graded.length ? Math.round((graded.reduce((t, r) => t + (r.average ?? 0), 0) / graded.length) * 10) / 10 : null;

  return (
    <>
      {header(
        <a
          href={api.reports.exportUrl(API_BASE, { report: "grades", format: "csv", courseId: selected.id })}
          className="inline-flex h-9 items-center gap-2 rounded-[10px] border border-line bg-card px-3.5 text-[13px] font-semibold text-ink hover:bg-primary-50"
        >
          <Download className="h-4 w-4" /> Export CSV
        </a>,
      )}
      <div className="scrollbar-none -mx-1 mb-5 flex gap-2 overflow-x-auto px-1">
        {list.map((c) => (
          <Link
            key={c.id}
            to={`${base}?course=${c.id}`}
            preventScrollReset
            className={cn(
              "shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold",
              selected.id === c.id ? "bg-primary text-white" : "border border-line bg-card text-ink-soft hover:border-primary/40",
            )}
          >
            {c.title}
          </Link>
        ))}
      </div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="grid flex-1 grid-cols-3 gap-3 sm:max-w-xl">
          {[
            { label: "Students", value: rows.length },
            { label: "Assignments", value: cols.length },
            { label: "Class average", value: classAverage == null ? "—" : `${classAverage}%` },
          ].map((s) => (
            <Card key={s.label} className="p-4">
              <p className="text-xl font-bold text-ink">{s.value}</p>
              <p className="text-xs text-muted">{s.label}</p>
            </Card>
          ))}
        </div>
        {unpublished.length ? (
          <div className="flex flex-col items-end gap-1">
            <Button size="sm" onClick={() => publish.mutate(unpublished)} disabled={publish.isPending}>
              <Send className="h-4 w-4" /> Publish {unpublished.length} grade{unpublished.length === 1 ? "" : "s"}
            </Button>
            {publish.isError ? <p className="text-xs text-danger">{errorMessage(publish.error)}</p> : null}
          </div>
        ) : null}
      </div>
      {loading ? (
        <PageLoader />
      ) : rows.length === 0 ? (
        <EmptyState icon={<Award />} title="No students enrolled" />
      ) : (
        <div className="overflow-x-auto rounded-card border border-line/70 bg-card shadow-card">
          <table className="w-full min-w-max border-collapse text-sm">
            <thead>
              <tr className="border-b border-line bg-background/60 text-left text-[11px] font-semibold uppercase tracking-wide text-muted">
                <th className="sticky left-0 z-10 bg-background px-4 py-3">Student</th>
                {cols.map((a) => (
                  <th key={a.id} className="max-w-[140px] px-3 py-3 font-semibold">
                    <Link to={`/${user.segment}/assignments/${a.id}`} className="line-clamp-2 normal-case tracking-normal text-ink hover:text-primary" title={a.title}>
                      {a.title}
                    </Link>
                    <span className="mt-0.5 block font-medium normal-case tracking-normal text-muted">
                      {formatShortDate(a.dueDate, user.timeZone)} · /{a.maximumMarks}
                    </span>
                  </th>
                ))}
                <th className="px-4 py-3 text-right">Average</th>
                <th className="px-4 py-3 text-right">Points</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {rows.map(({ student, average, points }) => (
                <tr key={student.id} className="hover:bg-primary-50/40">
                  <td className="sticky left-0 z-10 bg-card px-4 py-2.5">
                    <Link to={`/${user.segment}/students/${student.id}`} className="flex items-center gap-2.5">
                      <Avatar name={student.fullName} src={student.avatarUrl} size={30} />
                      <span className="whitespace-nowrap font-medium text-ink hover:text-primary">{student.fullName}</span>
                    </Link>
                  </td>
                  {cols.map((a) => {
                    const g = cells.get(`${student.id}:${a.id}`);
                    const pending = waiting.get(`${student.id}:${a.id}`);
                    const target = g?.submissionId ?? pending;
                    const content = g ? (
                      <span className={cn("font-semibold", cellTone(g.percentage))} title={g.publishedAt ? `${g.gradeLetter} · published` : `${g.gradeLetter} · not published`}>
                        {g.marks}
                        {!g.publishedAt ? <span className="ml-0.5 align-super text-[9px] text-warning-600">●</span> : null}
                      </span>
                    ) : pending ? (
                      <span className="rounded-full bg-info-light px-2 py-0.5 text-[10px] font-semibold text-info">Review</span>
                    ) : (
                      <span className="text-muted-light">—</span>
                    );
                    return (
                      <td key={a.id} className="px-3 py-2.5 text-center">
                        {target ? (
                          <Link to={`/${user.segment}/assignments/${a.id}?submission=${target}`} className="inline-block min-w-8 rounded px-1 hover:bg-primary-50">
                            {content}
                          </Link>
                        ) : (
                          content
                        )}
                      </td>
                    );
                  })}
                  <td className="px-4 py-2.5 text-right font-semibold text-ink">{average == null ? "—" : `${average}%`}</td>
                  <td className="px-4 py-2.5 text-right font-bold text-primary">{points == null ? "—" : points.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {unpublished.length ? (
        <p className="mt-3 text-xs text-muted">
          <span className="text-warning-600">●</span> Not yet visible to the student.
        </p>
      ) : null}
    </>
  );
}
