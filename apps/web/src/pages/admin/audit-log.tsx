import { useSearchParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { ScrollText, ShieldAlert } from "lucide-react";
import type { AuditLogEntry } from "@learnova/shared-types";
import { PageHeader } from "@/components/layout/page-header";
import { useShell } from "@/components/layout/shell-context";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Select } from "@/components/ui/form";
import { QueryState } from "@/components/ui/query-state";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/dates";
import { humanize } from "@/lib/utils";

/** Action prefixes the API records, grouped the way an administrator looks for them. */
const AREAS: [string, string][] = [
  ["auth", "Sign-ins and passwords"],
  ["user", "Accounts"],
  ["course", "Courses"],
  ["category", "Course categories"],
  ["enrollment", "Enrollments"],
  ["assignment", "Assignments"],
  ["grade", "Grades"],
  ["attendance", "Attendance"],
  ["liveclass", "Live classes"],
  ["resource", "Resources"],
  ["announcement", "Announcements"],
  ["settings", "Settings"],
  ["term", "Academic terms"],
  ["report", "Report exports"],
];

const WARNING = /(failed|locked|reuse|deleted)$/;

/** "course.thumbnail_updated" → "Course: thumbnail updated" */
function describe(action: string) {
  const [area = "", what = ""] = action.split(".");
  const label = AREAS.find(([key]) => key === area)?.[1] ?? humanize(area);
  return `${label}: ${what.replace(/_/g, " ")}`;
}

/** Short, readable summary of an entry's metadata (scalars as values, lists as counts). */
function details(metadata: AuditLogEntry["metadata"]) {
  if (!metadata) return "";
  return Object.entries(metadata)
    .filter(([, v]) => v !== null && v !== undefined && v !== "")
    .map(([k, v]) => `${humanize(k)}: ${Array.isArray(v) ? v.length : typeof v === "object" ? "…" : String(v)}`)
    .join(" · ");
}

export function AuditLogPage() {
  const { user } = useShell();
  const [params, setParams] = useSearchParams();
  const area = params.get("area") || undefined;
  const page = Math.max(1, Number(params.get("page") ?? 1));
  const log = useQuery({
    queryKey: ["audit-logs", area, page],
    queryFn: () => api.settings.auditLogs({ action: area ? `${area}.` : undefined, page, pageSize: 25 }),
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
      <PageHeader title="Audit Log" subtitle="Sign-ins, account changes and other administrative actions" backHref="/admin/settings" />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Select aria-label="Area" className="h-10 w-full sm:w-64" value={area ?? ""} onChange={(e) => go({ area: e.target.value || undefined, page: undefined })}>
          <option value="">All activity</option>
          {AREAS.map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </Select>
      </div>
      <QueryState query={log}>
        {(res) =>
          res.data.length === 0 ? (
            <EmptyState icon={<ScrollText />} title="No activity recorded" description={area ? "Nothing in this area yet. Try another filter." : undefined} />
          ) : (
            <>
              <Card className="divide-y divide-line/70 p-2">
                {res.data.map((e) => {
                  const summary = details(e.metadata);
                  return (
                    <div key={e.id} className="flex items-start gap-3 rounded-xl p-3">
                      {e.actor ? (
                        <Avatar name={e.actor.fullName} src={e.actor.avatarUrl} size={36} />
                      ) : (
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#f1f1f7] text-muted">
                          <ShieldAlert className="h-4 w-4" />
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <p className="text-sm font-semibold text-ink">{e.actor?.fullName ?? "System or signed-out user"}</p>
                          <Badge tone={WARNING.test(e.action) ? "red" : "purple"}>{describe(e.action)}</Badge>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-muted">
                          {humanize(e.entityType.replace(/([a-z])([A-Z])/g, "$1_$2"))}
                          {summary ? ` · ${summary}` : ""}
                        </p>
                      </div>
                      <div className="hidden shrink-0 text-right text-xs text-muted sm:block">
                        <p>{formatDateTime(e.createdAt, user.timeZone)}</p>
                        {e.ipAddress ? <p className="mt-0.5">{e.ipAddress}</p> : null}
                      </div>
                    </div>
                  );
                })}
              </Card>
              <div className="mt-3 flex items-center justify-between text-xs text-muted">
                <span>
                  {res.meta.total} entr{res.meta.total === 1 ? "y" : "ies"}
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
    </>
  );
}
