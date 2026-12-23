import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { UserPlus } from "lucide-react";
import { ENROLLMENT_STATUSES } from "@learnova/constants";
import type { Enrollment } from "@learnova/shared-types";
import { PageHeader } from "@/components/layout/page-header";
import { useShell } from "@/components/layout/shell-context";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import { QueryState } from "@/components/ui/query-state";
import { SubmitButton } from "@/components/ui/submit-button";
import { api, errorMessage } from "@/lib/api";
import { formatDate } from "@/lib/dates";
import type { ActionState } from "@/lib/types";
import { humanize } from "@/lib/utils";

const statusTone = { ACTIVE: "green", COMPLETED: "blue", DROPPED: "gray" } as const;

function EnrollForm() {
  const qc = useQueryClient();
  const students = useQuery({ queryKey: ["students", "options"], queryFn: () => api.students.list({ status: "ACTIVE", pageSize: 100 }), select: (p) => p.data });
  const courses = useQuery({ queryKey: ["courses", "options"], queryFn: () => api.courses.list({ pageSize: 100 }), select: (p) => p.data.filter((c) => c.status === "PUBLISHED") });
  const [picked, setPicked] = useState<string[]>([]);
  const [filter, setFilter] = useState("");
  const [state, setState] = useState<ActionState | null>(null);
  const enroll = useMutation({
    mutationFn: (courseIds: string[]) => api.enrollments.bulk({ studentIds: picked, courseIds }),
    onSuccess: (r) => {
      setState({ ok: true, message: `${r.created} enrollment${r.created === 1 ? "" : "s"} created${r.skipped.length ? `, ${r.skipped.length} skipped (already enrolled or not eligible)` : ""}.` });
      setPicked([]);
      qc.invalidateQueries({ queryKey: ["enrollments"] });
      qc.invalidateQueries({ queryKey: ["courses"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (e) => setState({ ok: false, message: errorMessage(e) }),
  });
  const term = filter.trim().toLowerCase();
  const list = (students.data ?? []).filter((s) => !term || `${s.fullName} ${s.email}`.toLowerCase().includes(term));

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const ids = new FormData(e.currentTarget).getAll("courseIds").map(String);
        if (!picked.length || !ids.length) return setState({ ok: false, message: "Choose at least one student and one course." });
        enroll.mutate(ids);
      }}
    >
      <FormMessage state={state} />
      <div>
        <p className="mb-1.5 text-sm font-medium text-ink">Students {picked.length ? <span className="text-muted">({picked.length} selected)</span> : null}</p>
        <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter students…" aria-label="Filter students" className="mb-2 h-9 text-[13px]" />
        <div className="max-h-56 space-y-1 overflow-y-auto rounded-xl border border-line p-1.5">
          {list.map((s) => (
            <label key={s.id} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-[13px] hover:bg-primary-50/60">
              <input
                type="checkbox"
                checked={picked.includes(s.id)}
                onChange={(e) => setPicked((p) => (e.target.checked ? [...p, s.id] : p.filter((x) => x !== s.id)))}
                className="h-4 w-4 accent-[#6C5CE7]"
              />
              <span className="min-w-0 truncate text-ink">{s.fullName}</span>
            </label>
          ))}
          {!list.length ? <p className="p-2 text-xs text-muted">No students match.</p> : null}
        </div>
      </div>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-ink">Courses</legend>
        <div className="space-y-1">
          {(courses.data ?? []).map((c) => (
            <label key={c.id} className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-line px-2.5 py-2 text-[13px] hover:bg-primary-50/60 has-[:checked]:border-primary has-[:checked]:bg-primary-50">
              <input type="checkbox" name="courseIds" value={c.id} className="h-4 w-4 accent-[#6C5CE7]" />
              <span className="min-w-0 truncate text-ink">{c.title}</span>
              <span className="ml-auto text-xs text-muted">{c.code}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <SubmitButton className="w-full" pending={enroll.isPending} pendingLabel="Enrolling…">
        Enroll
      </SubmitButton>
    </form>
  );
}

function RowActions({ row }: { row: Enrollment }) {
  const qc = useQueryClient();
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["enrollments"] });
    qc.invalidateQueries({ queryKey: ["courses"] });
    qc.invalidateQueries({ queryKey: ["students"] });
  };
  const update = useMutation({ mutationFn: (status: string) => api.enrollments.update(row.id, { status }), onSuccess: refresh, onError: (e) => window.alert(errorMessage(e)) });
  const drop = useMutation({ mutationFn: () => api.enrollments.drop(row.id), onSuccess: refresh, onError: (e) => window.alert(errorMessage(e)) });
  const busy = update.isPending || drop.isPending;
  return (
    <div className="flex shrink-0 gap-1.5">
      {row.status === "ACTIVE" ? (
        <>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => update.mutate("COMPLETED")}>
            Complete
          </Button>
          <Button size="sm" variant="ghost" className="text-danger hover:bg-danger-light hover:text-danger" disabled={busy} onClick={() => window.confirm("Drop this enrollment? Progress and grades are kept.") && drop.mutate()}>
            Drop
          </Button>
        </>
      ) : (
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => update.mutate("ACTIVE")}>
          Reactivate
        </Button>
      )}
    </div>
  );
}

export function AdminEnrollmentsPage() {
  const { user } = useShell();
  const [params, setParams] = useSearchParams();
  const course = params.get("course") || undefined;
  const status = params.get("status") || undefined;
  const search = params.get("q") || undefined;
  const page = Math.max(1, Number(params.get("page") ?? 1));
  const courses = useQuery({ queryKey: ["courses", "options"], queryFn: () => api.courses.list({ pageSize: 100 }), select: (p) => p.data });
  const list = useQuery({
    queryKey: ["enrollments", "admin", course, status, search, page],
    queryFn: () => api.enrollments.list({ courseId: course, status, search, page, pageSize: 50, order: "desc" }),
  });
  const go = (next: Record<string, string | undefined>) => {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(next)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    setParams(p);
  };

  return (
    <>
      <PageHeader title="Enrollments" subtitle="Enroll students in courses and manage their status" backHref="/admin/dashboard" />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <form
            className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_140px_auto]"
            onSubmit={(e) => {
              e.preventDefault();
              const d = new FormData(e.currentTarget);
              go({ q: String(d.get("q") ?? "").trim() || undefined, course: String(d.get("course") ?? "") || undefined, status: String(d.get("status") ?? "") || undefined, page: undefined });
            }}
          >
            <Input name="q" defaultValue={search} placeholder="Search student or course…" aria-label="Search" className="h-10" />
            <Select name="course" defaultValue={course ?? ""} aria-label="Course" className="h-10" key={courses.data?.length}>
              <option value="">All courses</option>
              {(courses.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </Select>
            <Select name="status" defaultValue={status ?? ""} aria-label="Status" className="h-10">
              <option value="">Any status</option>
              {ENROLLMENT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {humanize(s)}
                </option>
              ))}
            </Select>
            <button type="submit" className="h-10 rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-600">
              Filter
            </button>
          </form>
          <QueryState query={list}>
            {(res) =>
              res.data.length === 0 ? (
                <EmptyState icon={<UserPlus />} title="No enrollments found" />
              ) : (
                <>
                  <Card className="divide-y divide-line/70 p-2">
                    {res.data.map((r) => (
                      <div key={r.id} className="flex items-center gap-3 rounded-xl p-3">
                        <Avatar name={r.student.fullName} src={r.student.avatarUrl} size={36} />
                        <div className="min-w-0 flex-1">
                          <Link to={`/admin/students/${r.student.id}`} className="block truncate text-sm font-semibold text-ink hover:text-primary">
                            {r.student.fullName}
                          </Link>
                          <p className="truncate text-xs text-muted">
                            {r.course.title} · since {formatDate(r.enrolledAt, user.timeZone)}
                            {typeof (r as Enrollment & { progress?: number }).progress === "number" ? ` · ${(r as Enrollment & { progress?: number }).progress}% complete` : ""}
                          </p>
                        </div>
                        <Badge tone={statusTone[r.status as keyof typeof statusTone] ?? "gray"} className="hidden sm:inline-flex">
                          {humanize(r.status)}
                        </Badge>
                        <RowActions row={r} />
                      </div>
                    ))}
                  </Card>
                  <div className="mt-3 flex items-center justify-between text-xs text-muted">
                    <span>
                      {res.meta.total} enrollment{res.meta.total === 1 ? "" : "s"}
                    </span>
                    {res.meta.totalPages > 1 ? (
                      <span className="flex items-center gap-2">
                        <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => go({ page: String(page - 1) })}>
                          Previous
                        </Button>
                        Page {page} of {res.meta.totalPages}
                        <Button size="sm" variant="outline" disabled={page >= res.meta.totalPages} onClick={() => go({ page: String(page + 1) })}>
                          Next
                        </Button>
                      </span>
                    ) : null}
                  </div>
                </>
              )
            }
          </QueryState>
        </div>
        <Card className="h-fit p-5">
          <CardHeader title="Enroll Students" />
          <div className="mt-4">
            <EnrollForm />
          </div>
        </Card>
      </div>
    </>
  );
}
