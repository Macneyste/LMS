import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, FolderOpen, Trash2 } from "lucide-react";
import { RESOURCE_TYPES } from "@learnova/constants";
import type { Resource } from "@learnova/shared-types";
import { PageHeader } from "@/components/layout/page-header";
import { useShell } from "@/components/layout/shell-context";
import { ResourceIcon, resourceTypeLabel } from "@/components/resources/resource-icon";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FileUpload, type UploadedFile } from "@/components/ui/file-upload";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import { QueryState } from "@/components/ui/query-state";
import { SubmitButton } from "@/components/ui/submit-button";
import { api, errorMessage, fieldErrors } from "@/lib/api";
import { formatDate } from "@/lib/dates";
import { cn, formatBytes, humanize } from "@/lib/utils";

/** Opens a resource through the API, which records the download and returns a short-lived link. */
async function openResource(r: Resource) {
  const tab = window.open("about:blank", "_blank");
  try {
    const { url } = await api.resources.open(r.id);
    const target = url ?? r.url;
    if (tab && target) tab.location.href = target;
    else tab?.close();
  } catch (e) {
    tab?.close();
    window.alert(errorMessage(e));
  }
}

function ResourceForm({ courses, defaultCourseId }: { courses: { id: string; title: string }[]; defaultCourseId?: string }) {
  const { user } = useShell();
  const qc = useQueryClient();
  const [courseId, setCourseId] = useState(defaultCourseId ?? (user.role === "TEACHER" ? courses[0]?.id ?? "" : ""));
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [type, setType] = useState<(typeof RESOURCE_TYPES)[number]>("DOCUMENT");
  const save = useMutation({
    mutationFn: () =>
      api.resources.create({ courseId: courseId || null, title, description: description.trim() || null, type: url && !files.length ? "LINK" : type, fileId: files[0]?.id ?? null, url: files.length ? null : url.trim() || null }),
    onSuccess: () => {
      setFiles([]);
      setUrl("");
      setTitle("");
      setDescription("");
      void qc.invalidateQueries({ queryKey: ["resources"] });
    },
  });
  const errors = fieldErrors(save.error);

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <FormMessage state={save.isError ? { ok: false, message: Object.keys(errors).length ? "Please correct the highlighted fields." : errorMessage(save.error) } : save.isSuccess ? { ok: true, message: "Resource added." } : null} />
      <Field label="Course" htmlFor="res-course" errors={errors.courseId}>
        <Select id="res-course" value={courseId} onChange={(e) => setCourseId(e.target.value)}>
          {user.role === "ADMIN" ? <option value="">All students (no course)</option> : null}
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Title" htmlFor="res-title" errors={errors.title}>
        <Input id="res-title" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={160} />
      </Field>
      <Field label="Type" htmlFor="res-type">
        <Select id="res-type" value={type} onChange={(e) => setType(e.target.value as typeof type)}>
          {RESOURCE_TYPES.map((t) => (
            <option key={t} value={t}>
              {humanize(t)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="File" errors={errors.fileId}>
        <FileUpload purpose="RESOURCE" courseId={courseId || undefined} value={files} onChange={setFiles} label="Upload a file" />
      </Field>
      {files.length === 0 ? (
        <Field label="…or a link" htmlFor="res-url" errors={errors.url}>
          <Input id="res-url" type="url" placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />
        </Field>
      ) : null}
      <Field label="Description" htmlFor="res-description" errors={errors.description}>
        <Textarea id="res-description" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
      </Field>
      <SubmitButton className="w-full" pending={save.isPending} pendingLabel="Saving…" disabled={!title.trim() || (!files.length && !url.trim())}>
        Add resource
      </SubmitButton>
    </form>
  );
}

export function ResourcesPage() {
  const { user } = useShell();
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const base = `/${user.segment}/resources`;
  const q = params.get("q")?.trim().slice(0, 80) ?? "";
  const courses = useQuery({ queryKey: ["courses", "manageable"], queryFn: () => api.courses.list({ pageSize: 100 }), select: (p) => p.data.map((c) => ({ id: c.id, title: c.title })) });
  const selected = courses.data?.some((c) => c.id === params.get("course")) ? params.get("course")! : undefined;
  const list = useQuery({ queryKey: ["resources", { courseId: selected, q }], queryFn: () => api.resources.list({ courseId: selected, search: q || undefined, pageSize: 100 }), select: (p) => p.data });
  const remove = useMutation({ mutationFn: (id: string) => api.resources.remove(id), onSuccess: () => qc.invalidateQueries({ queryKey: ["resources"] }) });
  const canManage = user.role !== "STUDENT";
  const href = (id?: string) => {
    const next = new URLSearchParams();
    if (id) next.set("course", id);
    if (q) next.set("q", q);
    const s = next.toString();
    return s ? `${base}?${s}` : base;
  };

  return (
    <>
      <PageHeader title="Resources" subtitle="Course materials, notes and links" backHref={`/${user.segment}/dashboard`} />
      <div className={cn("grid gap-5", canManage && "lg:grid-cols-3")}>
        <div className={cn("space-y-4", canManage && "lg:col-span-2")}>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="scrollbar-none -mx-1 flex flex-1 gap-2 overflow-x-auto px-1">
              {[{ id: undefined, title: "All" }, ...(courses.data ?? [])].map((c) => (
                <Link
                  key={c.id ?? "all"}
                  to={href(c.id)}
                  preventScrollReset
                  className={cn(
                    "shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition-colors",
                    selected === c.id ? "bg-primary text-white" : "border border-line bg-card text-ink-soft hover:border-primary/40",
                  )}
                >
                  {c.title}
                </Link>
              ))}
            </div>
            <form
              className="sm:w-56"
              onSubmit={(e) => {
                e.preventDefault();
                const value = String(new FormData(e.currentTarget).get("q") ?? "").trim();
                const next = new URLSearchParams(params);
                if (value) next.set("q", value);
                else next.delete("q");
                setParams(next);
              }}
            >
              <Input name="q" defaultValue={q} placeholder="Search resources…" aria-label="Search resources" className="h-10" />
            </form>
          </div>
          <QueryState query={list}>
            {(rows) =>
              rows.length === 0 ? (
                <EmptyState icon={<FolderOpen />} title="No resources found" description={q ? "Try a different search." : "Course materials will appear here."} />
              ) : (
                <ul className="space-y-3">
                  {rows.map((r) => (
                    <li key={r.id} className="flex items-center gap-3.5 rounded-2xl border border-line/70 bg-card p-3.5 shadow-card">
                      <ResourceIcon type={r.type} mimeType={r.file?.mimeType} />
                      <div className="min-w-0 flex-1">
                        <button type="button" onClick={() => void openResource(r)} className="block max-w-full truncate text-left text-sm font-semibold text-ink hover:text-primary">
                          {r.title}
                        </button>
                        <p className="truncate text-xs text-muted">
                          {[r.course?.title ?? "All students", resourceTypeLabel(r.type, r.file?.mimeType), formatBytes(r.file?.size), formatDate(r.createdAt, user.timeZone), canManage ? `${r.downloadCount} opens` : null]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                        {r.description ? <p className="mt-1 line-clamp-2 text-xs text-ink-soft">{r.description}</p> : null}
                      </div>
                      <button type="button" onClick={() => void openResource(r)} aria-label={`Open ${r.title}`} className="flex h-9 w-9 items-center justify-center rounded-lg text-primary hover:bg-primary-50">
                        <ExternalLink className="h-4 w-4" />
                      </button>
                      {r.canEdit ? (
                        <button
                          type="button"
                          aria-label={`Delete ${r.title}`}
                          disabled={remove.isPending}
                          onClick={() => window.confirm(`Delete “${r.title}”?`) && remove.mutate(r.id)}
                          className="flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-danger-light hover:text-danger"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )
            }
          </QueryState>
        </div>
        {canManage && courses.data ? (
          <Card className="h-fit p-5">
            <CardHeader title="Add Resource" />
            <div className="mt-4">
              <ResourceForm key={selected ?? "all"} courses={courses.data} defaultCourseId={selected} />
            </div>
          </Card>
        ) : null}
      </div>
    </>
  );
}
