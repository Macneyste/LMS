import { useSearchParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { BarChart3, Download } from "lucide-react";
import { REPORT_KINDS, type ReportKind } from "@learnova/validation";
import type { ReportData } from "@learnova/shared-types";
import { PageHeader } from "@/components/layout/page-header";
import { useShell } from "@/components/layout/shell-context";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select } from "@/components/ui/form";
import { QueryState } from "@/components/ui/query-state";
import { Table, TD, TH, THead, TR } from "@/components/ui/table";
import { TabLinks } from "@/components/ui/tabs";
import { API_BASE, api } from "@/lib/api";
import { formatDate, formatDateTime } from "@/lib/dates";
import { humanize } from "@/lib/utils";

const LABELS: Record<ReportKind, string> = {
  students: "Students",
  teachers: "Teachers",
  courses: "Courses",
  attendance: "Attendance",
  assignments: "Assignments",
  grades: "Grades",
  progress: "Progress",
};

function cell(value: string | number | null, type: ReportData["columns"][number]["type"], tz: string) {
  if (value == null || value === "") return "—";
  if (type === "percent") return `${value}%`;
  if (type === "date") return formatDate(String(value), tz);
  if (typeof value === "string" && /^[A-Z_]+$/.test(value)) return humanize(value);
  return String(value);
}

export function AdminReportsPage() {
  const { user } = useShell();
  const tz = user.timeZone;
  const [params, setParams] = useSearchParams();
  const kind = (REPORT_KINDS as readonly string[]).includes(params.get("kind") ?? "") ? (params.get("kind") as ReportKind) : "students";
  const filters = { from: params.get("from") || undefined, to: params.get("to") || undefined, courseId: params.get("course") || undefined };
  const courses = useQuery({ queryKey: ["courses", "options"], queryFn: () => api.courses.list({ pageSize: 100 }), select: (p) => p.data });
  const report = useQuery({ queryKey: ["reports", kind, filters], queryFn: () => api.reports.get(kind, filters) });
  const exportHref = (format: "csv" | "xlsx" | "pdf") => api.reports.exportUrl(API_BASE, { report: kind, format, ...filters });
  const tabHref = (k: string) => {
    const p = new URLSearchParams(params);
    p.set("kind", k);
    return `/admin/reports?${p}`;
  };

  return (
    <>
      <PageHeader
        title="Reports"
        subtitle="Institution-wide figures you can filter and export"
        backHref="/admin/dashboard"
        action={
          <div className="flex gap-2">
            {(["csv", "xlsx", "pdf"] as const).map((f) => (
              <a key={f} href={exportHref(f)} className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-line bg-card px-3 text-[13px] font-semibold text-ink hover:bg-primary-50">
                <Download className="h-4 w-4" /> {f.toUpperCase()}
              </a>
            ))}
          </div>
        }
      />
      <TabLinks className="mb-4" tabs={REPORT_KINDS.map((k) => ({ label: LABELS[k], href: tabHref(k), active: k === kind }))} />
      <form
        className="mb-5 grid grid-cols-1 gap-2 sm:grid-cols-[1fr_160px_160px_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          const d = new FormData(e.currentTarget);
          const p = new URLSearchParams({ kind });
          for (const k of ["course", "from", "to"]) {
            const v = String(d.get(k) ?? "");
            if (v) p.set(k, v);
          }
          setParams(p);
        }}
      >
        <Select name="course" defaultValue={filters.courseId ?? ""} aria-label="Course" className="h-10" key={courses.data?.length}>
          <option value="">All courses</option>
          {(courses.data ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </Select>
        <Input name="from" type="date" defaultValue={filters.from} aria-label="From" className="h-10" />
        <Input name="to" type="date" defaultValue={filters.to} aria-label="To" className="h-10" />
        <button type="submit" className="h-10 rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-600">
          Apply
        </button>
      </form>
      <QueryState query={report}>
        {(r) => (
          <>
            {Object.keys(r.summary).length ? (
              <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {Object.entries(r.summary).map(([k, v]) => (
                  <Card key={k} className="p-4">
                    <p className="text-xl font-bold text-ink">{v == null ? "—" : /average|rate|progress|attendance/i.test(k) && typeof v === "number" ? `${v}%` : String(v)}</p>
                    <p className="text-xs text-muted">{humanize(k.replace(/([A-Z])/g, "_$1"))}</p>
                  </Card>
                ))}
              </div>
            ) : null}
            {r.rows.length === 0 ? (
              <EmptyState icon={<BarChart3 />} title="No data for these filters" />
            ) : (
              <div className="overflow-x-auto rounded-card border border-line/70 bg-card shadow-card">
                <Table>
                  <THead>
                    <TR>
                      {r.columns.map((c) => (
                        <TH key={c.key} className={c.type === "number" || c.type === "percent" ? "text-right" : undefined}>
                          {c.label}
                        </TH>
                      ))}
                    </TR>
                  </THead>
                  <tbody className="divide-y divide-line/70">
                    {r.rows.map((row, i) => (
                      <TR key={i}>
                        {r.columns.map((c) => (
                          <TD key={c.key} className={c.type === "number" || c.type === "percent" ? "text-right tabular-nums" : "whitespace-nowrap"}>
                            {cell(row[c.key], c.type, tz)}
                          </TD>
                        ))}
                      </TR>
                    ))}
                  </tbody>
                </Table>
              </div>
            )}
            <p className="mt-3 text-xs text-muted">
              {r.title} · {r.rows.length} row{r.rows.length === 1 ? "" : "s"} · generated {formatDateTime(r.generatedAt, tz)}
            </p>
          </>
        )}
      </QueryState>
    </>
  );
}
