import { useState } from "react";
import { useNavigate, useParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, Eye, EyeOff, ImagePlus, Pencil, Trash2 } from "lucide-react";
import type { Course, CourseDetail } from "@learnova/shared-types";
import { CourseIcon, courseIconKeys } from "@/components/icons";
import { PageHeader } from "@/components/layout/page-header";
import { Avatar } from "@/components/ui/avatar";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import { QueryState } from "@/components/ui/query-state";
import { Spinner } from "@/components/ui/spinner";
import { SubmitButton } from "@/components/ui/submit-button";
import { api, errorMessage, fieldErrors } from "@/lib/api";
import type { ActionState } from "@/lib/types";
import { cn, toneOf } from "@/lib/utils";
import { CourseManagePage } from "../staff/courses";

const TONES = ["primary", "info", "success", "warning", "danger"] as const;

function CourseForm({ existing }: { existing?: Course | CourseDetail }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const categories = useQuery({ queryKey: ["courses", "categories"], queryFn: api.courses.categories });
  const teachers = useQuery({ queryKey: ["teachers", "options"], queryFn: () => api.teachers.list({ status: "ACTIVE", pageSize: 100 }), select: (p) => p.data, enabled: !existing });
  const [color, setColor] = useState<string>(existing?.color ?? "primary");
  const [icon, setIcon] = useState<string>(existing?.icon ?? "book");
  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) => (existing ? api.courses.update(existing.id, body) : api.courses.create(body)),
    onSuccess: (saved) => {
      qc.invalidateQueries({ queryKey: ["courses"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      navigate(`/admin/courses/${saved.id}`);
    },
  });
  const errors = fieldErrors(save.error);
  const back = existing ? `/admin/courses/${existing.id}` : "/admin/courses";
  const day = (v: string | null | undefined) => (v ? v.slice(0, 10) : "");

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        const d = new FormData(e.currentTarget);
        const text = (k: string) => String(d.get(k) ?? "").trim() || null;
        const body: Record<string, unknown> = {
          title: text("title"),
          code: text("code"),
          description: text("description"),
          categoryId: text("categoryId"),
          color,
          icon,
          credits: Number(d.get("credits") ?? 0),
          startDate: text("startDate"),
          endDate: text("endDate"),
        };
        if (!existing) body.teacherIds = d.getAll("teacherIds").map(String);
        save.mutate(body);
      }}
    >
      <FormMessage state={save.isError ? { ok: false, message: Object.keys(errors).length ? "Please correct the highlighted fields." : errorMessage(save.error) } : null} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field label="Course title" htmlFor="title" errors={errors.title} className="sm:col-span-2">
          <Input id="title" name="title" required maxLength={160} defaultValue={existing?.title} />
        </Field>
        <Field label="Code" htmlFor="code" errors={errors.code}>
          <Input id="code" name="code" required maxLength={24} defaultValue={existing?.code} placeholder="DS" className="uppercase" />
        </Field>
      </div>
      <Field label="Description" htmlFor="description" errors={errors.description}>
        <Textarea id="description" name="description" rows={4} maxLength={5000} defaultValue={existing?.description ?? ""} />
      </Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <Field label="Category" htmlFor="categoryId" errors={errors.categoryId} className="sm:col-span-2">
          <Select id="categoryId" name="categoryId" defaultValue={existing?.categoryId ?? ""} key={categories.data?.length}>
            <option value="">No category</option>
            {(categories.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Credits" htmlFor="credits" errors={errors.credits}>
          <Input id="credits" name="credits" type="number" min={0} max={30} required defaultValue={existing?.credits ?? 4} />
        </Field>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Starts" htmlFor="startDate" errors={errors.startDate}>
          <Input id="startDate" name="startDate" type="date" defaultValue={day(existing?.startDate)} />
        </Field>
        <Field label="Ends" htmlFor="endDate" errors={errors.endDate}>
          <Input id="endDate" name="endDate" type="date" defaultValue={day(existing?.endDate)} />
        </Field>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <p className="mb-1.5 text-sm font-medium text-ink">Colour</p>
          <div className="flex gap-2" role="radiogroup" aria-label="Course colour">
            {TONES.map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={color === t}
                aria-label={t}
                onClick={() => setColor(t)}
                className={cn("h-9 w-9 rounded-xl ring-offset-2", toneOf(t).bar, color === t && "ring-2 ring-primary")}
              />
            ))}
          </div>
        </div>
        <div>
          <p className="mb-1.5 text-sm font-medium text-ink">Icon</p>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Course icon">
            {courseIconKeys
              .filter((k) => k !== "circuit")
              .map((k) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={icon === k}
                  aria-label={k}
                  onClick={() => setIcon(k)}
                  className={cn(
                    "flex h-9 w-9 items-center justify-center rounded-xl border [&_svg]:h-[18px] [&_svg]:w-[18px]",
                    icon === k ? cn("border-transparent", toneOf(color).bg, toneOf(color).text) : "border-line text-muted hover:text-ink",
                  )}
                >
                  <CourseIcon icon={k} />
                </button>
              ))}
          </div>
        </div>
      </div>
      {!existing && teachers.data?.length ? (
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink">Teachers</legend>
          <p className="mb-2 text-xs text-muted">The first teacher you tick becomes the primary teacher. You can change staffing later.</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {teachers.data.map((t) => (
              <label key={t.id} className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-line px-3 py-2.5 text-sm hover:bg-primary-50/60 has-[:checked]:border-primary has-[:checked]:bg-primary-50">
                <input type="checkbox" name="teacherIds" value={t.id} className="h-4 w-4 accent-[#6C5CE7]" />
                <Avatar name={t.fullName} src={t.avatarUrl} size={24} />
                <span className="min-w-0 truncate text-ink">{t.fullName}</span>
              </label>
            ))}
          </div>
          {errors.teacherIds ? <p className="mt-1 text-xs text-danger">{errors.teacherIds}</p> : null}
        </fieldset>
      ) : null}
      <p className="text-xs text-muted">{existing ? "" : "New courses start as drafts. Publish them when the content is ready."}</p>
      <div className="flex flex-wrap gap-3">
        <SubmitButton pending={save.isPending} pendingLabel="Saving…">
          {existing ? "Save course" : "Create course"}
        </SubmitButton>
        <ButtonLink to={back} variant="outline">
          Cancel
        </ButtonLink>
      </div>
    </form>
  );
}

export function AdminCourseNewPage() {
  return (
    <>
      <PageHeader title="New Course" backHref="/admin/courses" />
      <Card className="max-w-3xl p-5 sm:p-6">
        <CourseForm />
      </Card>
    </>
  );
}

export function AdminCourseEditPage() {
  const { courseId = "" } = useParams();
  const course = useQuery({ queryKey: ["courses", courseId], queryFn: () => api.courses.get(courseId) });
  return (
    <>
      <PageHeader title="Edit Course" backHref={`/admin/courses/${courseId}`} />
      <Card className="max-w-3xl p-5 sm:p-6">
        <QueryState query={course}>{(c) => <CourseForm existing={c} />}</QueryState>
      </Card>
    </>
  );
}

function CourseActions({ course }: { course: CourseDetail }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const run = useMutation({
    mutationFn: async (action: "publish" | "unpublish" | "archive" | "delete") => {
      if (action === "publish") return api.courses.publish(course.id, true);
      if (action === "unpublish") return api.courses.publish(course.id, false);
      if (action === "archive") return api.courses.archive(course.id);
      return api.courses.remove(course.id);
    },
    onSuccess: (_d, action) => {
      qc.invalidateQueries({ queryKey: ["courses"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      if (action === "delete") navigate("/admin/courses", { replace: true });
    },
    onError: (e) => window.alert(errorMessage(e)),
  });
  return (
    <div className="flex flex-wrap gap-2">
      <ButtonLink to={`/admin/courses/${course.id}/edit`} variant="outline" size="sm">
        <Pencil className="h-4 w-4" /> Edit
      </ButtonLink>
      {course.status === "PUBLISHED" ? (
        <Button size="sm" variant="outline" disabled={run.isPending} onClick={() => window.confirm("Unpublish this course? Students lose access until it is published again.") && run.mutate("unpublish")}>
          <EyeOff className="h-4 w-4" /> Unpublish
        </Button>
      ) : (
        <Button size="sm" disabled={run.isPending} onClick={() => run.mutate("publish")}>
          <Eye className="h-4 w-4" /> Publish
        </Button>
      )}
      {course.status !== "ARCHIVED" ? (
        <Button size="sm" variant="ghost" disabled={run.isPending} onClick={() => window.confirm("Archive this course? It becomes read-only and all records are kept.") && run.mutate("archive")}>
          <Archive className="h-4 w-4" /> Archive
        </Button>
      ) : null}
      {course.counts.students === 0 && course.counts.assignments === 0 ? (
        <Button size="sm" variant="ghost" className="text-danger hover:bg-danger-light hover:text-danger" disabled={run.isPending} onClick={() => window.confirm("Delete this course permanently?") && run.mutate("delete")}>
          <Trash2 className="h-4 w-4" /> Delete
        </Button>
      ) : null}
    </div>
  );
}

function StaffingPanel({ course }: { course: CourseDetail }) {
  const qc = useQueryClient();
  const teachers = useQuery({ queryKey: ["teachers", "options"], queryFn: () => api.teachers.list({ status: "ACTIVE", pageSize: 100 }), select: (p) => p.data });
  const [adding, setAdding] = useState("");
  const save = useMutation({
    mutationFn: ({ ids, primary }: { ids: string[]; primary?: string }) => api.courses.setTeachers(course.id, ids, primary),
    onSuccess: () => {
      setAdding("");
      qc.invalidateQueries({ queryKey: ["courses"] });
      qc.invalidateQueries({ queryKey: ["teachers"] });
    },
  });
  const ids = course.teachers.map((t) => t.id);
  const primary = course.teachers.find((t) => t.isPrimary)?.id;
  return (
    <Card className="p-5">
      <CardHeader title="Teachers" />
      {save.isError ? <p className="mt-2 text-xs text-danger">{errorMessage(save.error)}</p> : null}
      <ul className="mt-3 divide-y divide-line/70">
        {course.teachers.map((t) => (
          <li key={t.id} className="flex items-center gap-3 py-2.5">
            <Avatar name={t.fullName} src={t.avatarUrl} size={32} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold text-ink">{t.fullName}</p>
              <p className="text-[11px] text-muted">{t.isPrimary ? "Primary teacher" : "Co-teacher"}</p>
            </div>
            {!t.isPrimary ? (
              <button type="button" className="text-[11px] font-semibold text-primary hover:underline" disabled={save.isPending} onClick={() => save.mutate({ ids, primary: t.id })}>
                Make primary
              </button>
            ) : null}
            <button
              type="button"
              className="text-[11px] font-semibold text-danger hover:underline"
              disabled={save.isPending}
              onClick={() => {
                const next = ids.filter((id) => id !== t.id);
                if (window.confirm(`Remove ${t.fullName} from this course?`)) save.mutate({ ids: next, primary: primary === t.id ? next[0] : primary });
              }}
            >
              Remove
            </button>
          </li>
        ))}
        {!course.teachers.length ? <li className="py-2 text-sm text-muted">No teachers assigned.</li> : null}
      </ul>
      <div className="mt-3 flex gap-2">
        <Select value={adding} onChange={(e) => setAdding(e.target.value)} aria-label="Teacher to add" className="flex-1">
          <option value="">Add a teacher…</option>
          {(teachers.data ?? [])
            .filter((t) => !ids.includes(t.id))
            .map((t) => (
              <option key={t.id} value={t.id}>
                {t.fullName}
              </option>
            ))}
        </Select>
        <Button variant="secondary" disabled={!adding || save.isPending} onClick={() => save.mutate({ ids: [...ids, adding], primary: primary ?? adding })}>
          Add
        </Button>
      </div>
    </Card>
  );
}

function ThumbnailPanel({ course }: { course: CourseDetail }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState<ActionState | null>(null);
  const [uploading, setUploading] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ["courses"] });
  const upload = async (file: File) => {
    setStatus(null);
    setUploading(true);
    try {
      const saved = await api.files.upload(file, "COURSE_THUMBNAIL", course.id);
      await api.courses.setThumbnail(course.id, saved.id);
      await refresh();
      setStatus({ ok: true, message: "Thumbnail updated." });
    } catch (e) {
      setStatus({ ok: false, message: errorMessage(e) });
    } finally {
      setUploading(false);
    }
  };
  const remove = useMutation({
    mutationFn: () => api.courses.removeThumbnail(course.id),
    onSuccess: async () => {
      await refresh();
      setStatus({ ok: true, message: "Thumbnail removed." });
    },
    onError: (e) => setStatus({ ok: false, message: errorMessage(e) }),
  });
  const tone = toneOf(course.color);
  return (
    <Card className="p-5">
      <CardHeader title="Thumbnail" />
      <div className="mt-3 overflow-hidden rounded-xl border border-line">
        {course.thumbnailUrl ? (
          <img src={course.thumbnailUrl} alt={`${course.title} thumbnail`} className="aspect-video w-full object-cover" />
        ) : (
          <div className={cn("flex aspect-video w-full items-center justify-center [&_svg]:h-8 [&_svg]:w-8", tone.bg, tone.text)}>
            <CourseIcon icon={course.icon} />
          </div>
        )}
      </div>
      <p className="mt-2 text-xs text-muted">JPEG, PNG or WebP, up to 5 MB.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl bg-primary-light px-3.5 text-[13px] font-semibold text-primary hover:bg-[#e6e2ff]">
          {uploading ? <Spinner /> : <ImagePlus className="h-4 w-4" />} {uploading ? "Uploading…" : course.thumbnailUrl ? "Replace image" : "Upload image"}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            disabled={uploading}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void upload(file);
              e.target.value = "";
            }}
          />
        </label>
        {course.thumbnailUrl ? (
          <Button size="sm" variant="ghost" disabled={remove.isPending || uploading} onClick={() => remove.mutate()}>
            Remove
          </Button>
        ) : null}
      </div>
      <FormMessage className="mt-3" state={status} />
    </Card>
  );
}

export function AdminCourseDetailPage() {
  return (
    <CourseManagePage
      actions={(c) => <CourseActions course={c} />}
      aside={(c) => (
        <>
          <StaffingPanel course={c} />
          <ThumbnailPanel course={c} />
        </>
      )}
    />
  );
}
