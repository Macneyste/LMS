import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ExternalLink, FolderOpen } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/form";
import { formatDate } from "@/lib/dates";
import type { Resource, Role } from "@/lib/types";
import { cn, fileHref, formatBytes } from "@/lib/utils";
import { DeleteResourceButton } from "./delete-resource-button";
import { ResourceForm } from "./resource-form";
import { ResourceIcon, resourceTypeLabel } from "./resource-icon";

type Row = Resource & { course: { id: string; title: string } | null; uploader: { full_name: string } | null };

/** Shared resource library: students browse; teachers and admins also upload and delete. */
export async function ResourcesView({
  supabase,
  role,
  timeZone,
  courses,
  courseId,
  query,
}: {
  supabase: SupabaseClient;
  role: Role;
  timeZone: string;
  courses: { id: string; title: string }[];
  courseId?: string;
  query?: string;
}) {
  const base = `/${role}/resources`;
  const selected = courses.some((c) => c.id === courseId) ? courseId : undefined;
  let request = supabase
    .from("resources")
    .select("*, course:courses(id, title), uploader:profiles!resources_uploaded_by_fkey(full_name)")
    .order("created_at", { ascending: false })
    .limit(200);
  const scope = selected ? [selected] : courses.map((c) => c.id);
  request = request.in("course_id", scope.length ? scope : ["00000000-0000-0000-0000-000000000000"]);
  const q = query?.trim().slice(0, 80);
  if (q) request = request.ilike("title", `%${q.replace(/[%_]/g, "")}%`);
  const { data } = await request;
  const rows = (data ?? []) as unknown as Row[];
  const canManage = role !== "student";
  const href = (id?: string) => {
    const params = new URLSearchParams();
    if (id) params.set("course", id);
    if (q) params.set("q", q);
    const s = params.toString();
    return s ? `${base}?${s}` : base;
  };

  return (
    <div className={cn("grid gap-5", canManage && "lg:grid-cols-3")}>
      <div className={cn("space-y-4", canManage && "lg:col-span-2")}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="scrollbar-none -mx-1 flex flex-1 gap-2 overflow-x-auto px-1">
            {[{ id: undefined, title: "All" }, ...courses].map((c) => (
              <Link
                key={c.id ?? "all"}
                href={href(c.id)}
                scroll={false}
                className={cn(
                  "shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition-colors",
                  selected === c.id ? "bg-primary text-white" : "border border-line bg-card text-ink-soft hover:border-primary/40",
                )}
              >
                {c.title}
              </Link>
            ))}
          </div>
          <form action={base} className="sm:w-56">
            {selected ? <input type="hidden" name="course" value={selected} /> : null}
            <Input name="q" defaultValue={q} placeholder="Search resources…" aria-label="Search resources" className="h-10" />
          </form>
        </div>
        {rows.length === 0 ? (
          <EmptyState icon={<FolderOpen />} title="No resources found" description={q ? "Try a different search." : "Course materials will appear here."} />
        ) : (
          <ul className="space-y-3">
            {rows.map((r) => (
              <li key={r.id} className="flex items-center gap-3.5 rounded-2xl border border-line/70 bg-card p-3.5 shadow-card">
                <ResourceIcon type={r.file_type} />
                <div className="min-w-0 flex-1">
                  <a href={fileHref(r.file_url)} target="_blank" rel="noopener noreferrer" className="block truncate text-sm font-semibold text-ink hover:text-primary">
                    {r.title}
                  </a>
                  <p className="truncate text-xs text-muted">
                    {[r.course?.title, resourceTypeLabel(r.file_type), formatBytes(r.file_size), formatDate(r.created_at, timeZone)].filter(Boolean).join(" · ")}
                  </p>
                  {r.description ? <p className="mt-1 line-clamp-2 text-xs text-ink-soft">{r.description}</p> : null}
                </div>
                <a
                  href={fileHref(r.file_url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Open ${r.title}`}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-primary hover:bg-primary-50"
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
                {canManage ? <DeleteResourceButton id={r.id} title={r.title} /> : null}
              </li>
            ))}
          </ul>
        )}
      </div>
      {canManage ? (
        <Card className="h-fit p-5">
          <CardHeader title="Add Resource" />
          <div className="mt-4">
            <ResourceForm courses={courses} defaultCourseId={selected} />
          </div>
        </Card>
      ) : null}
    </div>
  );
}
