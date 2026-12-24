import { useState, type ReactNode } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, BookOpen, Clock3, Eye, FolderOpen, Layers, Pencil, PlayCircle, Plus, Search, Trash2, Users } from "lucide-react";
import type { Course, CourseDetail, CourseModule, LessonSummary } from "@learnova/shared-types";
import { CourseIcon } from "@/components/icons";
import { PageHeader } from "@/components/layout/page-header";
import { useShell } from "@/components/layout/shell-context";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FileUpload, type UploadedFile } from "@/components/ui/file-upload";
import { Field, Input, Select, Textarea, Toggle } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import { ProgressBar } from "@/components/ui/progress-bar";
import { QueryState } from "@/components/ui/query-state";
import { SubmitButton } from "@/components/ui/submit-button";
import { TabLinks } from "@/components/ui/tabs";
import { api, errorMessage, fieldErrors } from "@/lib/api";
import { relativeTime } from "@/lib/dates";
import { cn, humanize, shortTeacherName, toneOf } from "@/lib/utils";

const iconBtn =
  "flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-primary-50 hover:text-ink disabled:opacity-40 disabled:hover:bg-transparent";
const dangerBtn = `${iconBtn} hover:!bg-danger-light hover:!text-danger`;

const minutes = (seconds: number) => Math.round(seconds / 60);

function StatusBadge({ status }: { status: string }) {
  if (status === "PUBLISHED") return null;
  return <Badge tone={status === "DRAFT" ? "orange" : "gray"}>{humanize(status)}</Badge>;
}

export function ManagedCourseCard({ course, href }: { course: Course; href: string }) {
  const tone = toneOf(course.color);
  const avg = course.averageProgress ?? 0;
  return (
    <Link to={href} className="group flex flex-col rounded-card border border-line/70 bg-card p-5 shadow-card transition-shadow hover:shadow-pop">
      <div className="flex items-start justify-between gap-3">
        <span className={cn("flex h-12 w-12 items-center justify-center rounded-2xl [&_svg]:h-6 [&_svg]:w-6", tone.bg, tone.text)}>
          <CourseIcon icon={course.icon} />
        </span>
        {course.status !== "PUBLISHED" ? <StatusBadge status={course.status} /> : <span className="text-xs font-semibold text-muted">{course.code}</span>}
      </div>
      <h3 className="mt-4 line-clamp-1 text-base font-semibold text-ink group-hover:text-primary">{course.title}</h3>
      <p className="mt-1 line-clamp-2 min-h-[2.5rem] text-[13px] text-muted">{course.description || "No description yet."}</p>
      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft">
        <span className="flex items-center gap-1.5">
          <Users className="h-3.5 w-3.5 text-muted" /> {course.studentCount} students
        </span>
        <span className="flex items-center gap-1.5">
          <Layers className="h-3.5 w-3.5 text-muted" /> {course.moduleCount ?? 0} modules
        </span>
        <span className="flex items-center gap-1.5">
          <BookOpen className="h-3.5 w-3.5 text-muted" /> {course.credits} credits
        </span>
      </div>
      <div className="mt-4">
        <div className="mb-1.5 flex justify-between text-xs">
          <span className="text-muted">Average progress</span>
          <span className={cn("font-semibold", tone.text)}>{avg}%</span>
        </div>
        <ProgressBar value={avg} barClassName={tone.bar} className="bg-[#f1f1f7]" label="Average progress" />
      </div>
      {course.teachers.length ? <p className="mt-3 truncate text-xs text-muted">{course.teachers.map((t) => shortTeacherName(t.fullName)).join(", ")}</p> : null}
    </Link>
  );
}

const STATUS_TABS = [
  { value: "", label: "All" },
  { value: "PUBLISHED", label: "Published" },
  { value: "DRAFT", label: "Draft" },
  { value: "ARCHIVED", label: "Archived" },
];

/** Course grid for teachers (assigned courses) and admins (every course). */
export function StaffCoursesPage() {
  const { user } = useShell();
  const [params, setParams] = useSearchParams();
  const status = params.get("status") ?? "";
  const search = params.get("q") ?? "";
  const base = `/${user.segment}/courses`;
  const list = useQuery({
    queryKey: ["courses", "manage", status, search],
    queryFn: () => api.courses.list({ pageSize: 100, status: status || undefined, search: search || undefined, sort: "title", order: "asc" }),
  });
  const admin = user.role === "ADMIN";
  return (
    <>
      <PageHeader
        title={admin ? "Courses" : "My Courses"}
        subtitle={admin ? "Create, publish and staff every course" : "Courses you teach"}
        action={
          admin ? (
            <div className="flex flex-wrap gap-2">
              <ButtonLink to={`${base}/categories`} variant="outline">
                <FolderOpen className="h-4 w-4" /> Categories
              </ButtonLink>
              <ButtonLink to={`${base}/new`}>
                <Plus className="h-4 w-4" /> New course
              </ButtonLink>
            </div>
          ) : undefined
        }
      />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <TabLinks tabs={STATUS_TABS.map((t) => ({ label: t.label, href: t.value ? `${base}?status=${t.value}` : base, active: status === t.value }))} />
        <form
          className="relative w-full sm:w-64"
          onSubmit={(e) => {
            e.preventDefault();
            const q = String(new FormData(e.currentTarget).get("q") ?? "").trim();
            const next = new URLSearchParams(params);
            if (q) next.set("q", q);
            else next.delete("q");
            setParams(next);
          }}
        >
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <Input name="q" defaultValue={search} placeholder="Search courses" className="pl-9" aria-label="Search courses" />
        </form>
      </div>
      <QueryState query={list}>
        {(page) =>
          page.data.length === 0 ? (
            <EmptyState icon={<BookOpen />} title="No courses found" description={admin ? "Create a course to get started." : "Courses assigned to you will appear here."} />
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {page.data.map((c) => (
                <ManagedCourseCard key={c.id} course={c} href={`${base}/${c.id}`} />
              ))}
            </div>
          )
        }
      </QueryState>
    </>
  );
}

function useContentMutation<T>(fn: (arg: T) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["courses"] });
      qc.invalidateQueries({ queryKey: ["lessons"] });
    },
    onError: (e) => window.alert(errorMessage(e)),
  });
}

function ModuleForm({ courseId, module, onDone }: { courseId: string; module?: CourseModule; onDone: () => void }) {
  const save = useContentMutation((body: { title: string; description: string | null; published: boolean }) =>
    module ? api.content.updateModule(module.id, body) : api.courses.addModule(courseId, body),
  );
  const errors = fieldErrors(save.error);
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const d = new FormData(e.currentTarget);
        save.mutate(
          { title: String(d.get("title") ?? ""), description: String(d.get("description") ?? "") || null, published: d.get("published") === "on" },
          { onSuccess: onDone },
        );
      }}
    >
      <Field htmlFor={`mt-${module?.id ?? "new"}`} errors={errors.title}>
        <Input id={`mt-${module?.id ?? "new"}`} name="title" required maxLength={160} defaultValue={module?.title} placeholder="Module title" aria-label="Module title" autoFocus />
      </Field>
      <Textarea name="description" rows={2} maxLength={2000} defaultValue={module?.description ?? ""} placeholder="Short description (optional)" aria-label="Module description" />
      <Toggle name="published" label="Visible to students" defaultChecked={module?.published ?? true} className="py-1.5" />
      <div className="flex gap-2">
        <SubmitButton size="sm" pending={save.isPending} pendingLabel="Saving…">
          {module ? "Save module" : "Add module"}
        </SubmitButton>
        <Button type="button" size="sm" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function ModuleCard({ courseId, module, index, count, base }: { courseId: string; module: CourseModule; index: number; count: number; base: string }) {
  const [editing, setEditing] = useState(false);
  const move = useContentMutation((position: number) => api.content.updateModule(module.id, { position }));
  const remove = useContentMutation(() => api.content.deleteModule(module.id));
  const moveLesson = useContentMutation(({ id, position }: { id: string; position: number }) => api.content.updateLesson(id, { position }));
  const togglePublish = useContentMutation((l: LessonSummary) => api.content.updateLesson(l.id, { published: !l.published }));
  const removeLesson = useContentMutation((id: string) => api.content.deleteLesson(id));
  const busy = move.isPending || remove.isPending || moveLesson.isPending || removeLesson.isPending;
  const total = module.lessons.reduce((t, l) => t + l.duration, 0);

  return (
    <Card className="p-4 sm:p-5">
      {editing ? (
        <ModuleForm courseId={courseId} module={module} onDone={() => setEditing(false)} />
      ) : (
        <div className="flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-primary">
              Module {index + 1} {!module.published ? <Badge tone="orange">Hidden</Badge> : null}
            </p>
            <h3 className="mt-0.5 text-[15px] font-semibold text-ink">{module.title}</h3>
            {module.description ? <p className="mt-0.5 text-[13px] text-muted">{module.description}</p> : null}
            <p className="mt-1 text-xs text-muted">
              {module.lessons.length} lesson{module.lessons.length === 1 ? "" : "s"} · {minutes(total)} min
            </p>
          </div>
          <div className="flex items-center gap-0.5">
            <button type="button" className={iconBtn} aria-label="Move module up" disabled={busy || index === 0} onClick={() => move.mutate(index)}>
              <ArrowUp className="h-4 w-4" />
            </button>
            <button type="button" className={iconBtn} aria-label="Move module down" disabled={busy || index === count - 1} onClick={() => move.mutate(index + 2)}>
              <ArrowDown className="h-4 w-4" />
            </button>
            <button type="button" className={iconBtn} aria-label="Edit module" onClick={() => setEditing(true)}>
              <Pencil className="h-4 w-4" />
            </button>
            <button
              type="button"
              className={dangerBtn}
              aria-label="Delete module"
              disabled={busy}
              onClick={() => window.confirm(`Delete "${module.title}" and all of its lessons?`) && remove.mutate(undefined)}
            >
              <Trash2 className="h-4 w-4" />
            </button>
            <Link to={`${base}/lessons/new?module=${module.id}`} className="ml-1 inline-flex h-8 items-center gap-1 rounded-lg bg-primary-light px-2.5 text-xs font-semibold text-primary hover:bg-[#e6e2ff]">
              <Plus className="h-3.5 w-3.5" /> Lesson
            </Link>
          </div>
        </div>
      )}
      {module.lessons.length ? (
        <ol className="mt-4 divide-y divide-line/70 rounded-xl border border-line/70">
          {module.lessons.map((l, li) => (
            <li key={l.id} className="flex items-center gap-3 px-3 py-2.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-xs font-semibold text-primary">{li + 1}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink">{l.title}</p>
                <p className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
                  {minutes(l.duration)} min
                  {l.videoUrl || l.videoFileId ? (
                    <span className="flex items-center gap-1 text-primary">
                      <PlayCircle className="h-3 w-3" /> Video
                    </span>
                  ) : null}
                  {!l.isRequired ? <span>Optional</span> : null}
                  {typeof l.completions === "number" ? <span>{l.completions} completed</span> : null}
                </p>
              </div>
              <button
                type="button"
                onClick={() => togglePublish.mutate(l)}
                disabled={togglePublish.isPending}
                className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-semibold", l.published ? "bg-success-light text-success-600" : "bg-warning-light text-warning-600")}
                aria-label={l.published ? `Unpublish ${l.title}` : `Publish ${l.title}`}
              >
                {l.published ? "Published" : "Draft"}
              </button>
              <div className="flex shrink-0 items-center gap-0.5">
                <button type="button" className={iconBtn} aria-label="Move lesson up" disabled={busy || li === 0} onClick={() => moveLesson.mutate({ id: l.id, position: li })}>
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  className={iconBtn}
                  aria-label="Move lesson down"
                  disabled={busy || li === module.lessons.length - 1}
                  onClick={() => moveLesson.mutate({ id: l.id, position: li + 2 })}
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <Link to={`${base}/lessons/${l.id}/edit`} className={iconBtn} aria-label="Edit lesson">
                  <Pencil className="h-3.5 w-3.5" />
                </Link>
                <button
                  type="button"
                  className={dangerBtn}
                  aria-label="Delete lesson"
                  disabled={busy}
                  onClick={() => window.confirm(`Delete lesson "${l.title}"?`) && removeLesson.mutate(l.id)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-3 rounded-xl border border-dashed border-line p-4 text-center text-xs text-muted">No lessons in this module yet.</p>
      )}
    </Card>
  );
}

function AddModule({ courseId }: { courseId: string }) {
  const [open, setOpen] = useState(false);
  return open ? (
    <div className="rounded-2xl border border-dashed border-primary/40 bg-primary-50/40 p-4">
      <ModuleForm courseId={courseId} onDone={() => setOpen(false)} />
    </div>
  ) : (
    <Button variant="secondary" onClick={() => setOpen(true)}>
      <Plus className="h-4 w-4" /> Add module
    </Button>
  );
}

interface CourseStudentRow {
  enrollmentId: string;
  status: string;
  enrolledAt: string;
  student: { id: string; fullName: string; avatarUrl: string | null; email: string; studentNumber: string | null };
  progress: number;
  completedLessons: number;
  totalLessons: number;
  lastActivityAt: string | null;
  attendanceRate: number | null;
  averageGrade: number | null;
}

function CourseStudents({ courseId }: { courseId: string }) {
  const { user } = useShell();
  const rows = useQuery({ queryKey: ["courses", courseId, "students"], queryFn: () => api.courses.students(courseId), select: (d) => d as unknown as CourseStudentRow[] });
  return (
    <QueryState query={rows}>
      {(list) =>
        list.length === 0 ? (
          <EmptyState icon={<Users />} title="No students enrolled" />
        ) : (
          <Card className="divide-y divide-line/70 p-2">
            {list.map((r) => (
              <Link key={r.enrollmentId} to={`/${user.segment}/students/${r.student.id}`} className="flex items-center gap-3 rounded-xl p-3 hover:bg-primary-50/60">
                <Avatar name={r.student.fullName} src={r.student.avatarUrl} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{r.student.fullName}</p>
                  <p className="truncate text-xs text-muted">
                    {r.completedLessons}/{r.totalLessons} lessons
                    {r.attendanceRate != null ? ` · ${r.attendanceRate}% attendance` : ""}
                    {r.averageGrade != null ? ` · avg ${r.averageGrade}%` : ""}
                    {r.lastActivityAt ? ` · active ${relativeTime(r.lastActivityAt)}` : ""}
                    {r.status === "COMPLETED" ? " · Completed" : ""}
                  </p>
                </div>
                <div className="hidden w-32 sm:block">
                  <ProgressBar value={r.progress} label={`${r.student.fullName} progress`} />
                </div>
                <span className="w-10 text-right text-sm font-semibold text-primary">{r.progress}%</span>
                <Eye className="h-4 w-4 text-muted" />
              </Link>
            ))}
          </Card>
        )
      }
    </QueryState>
  );
}

export function CourseManagePage({ actions, aside }: { actions?: (course: CourseDetail) => ReactNode; aside?: (course: CourseDetail) => ReactNode } = {}) {
  const { courseId = "" } = useParams();
  const { user } = useShell();
  const [params] = useSearchParams();
  const course = useQuery({ queryKey: ["courses", courseId], queryFn: () => api.courses.get(courseId) });
  const base = `/${user.segment}/courses/${courseId}`;
  const current = params.get("tab") === "students" ? "students" : "content";

  return (
    <QueryState query={course}>
      {(c) => {
        const lessonCount = c.modules.reduce((s, m) => s + m.lessons.length, 0);
        const seconds = c.modules.reduce((s, m) => s + m.lessons.reduce((t, l) => t + l.duration, 0), 0);
        const tone = toneOf(c.color);
        const avg = c.averageProgress ?? 0;
        const stats = [
          { label: "Students", value: c.counts.students, icon: Users },
          { label: "Modules", value: c.modules.length, icon: Layers },
          { label: "Lessons", value: lessonCount, icon: BookOpen },
          { label: "Hours", value: (seconds / 3600).toFixed(1), icon: Clock3 },
        ];
        return (
          <>
            <PageHeader title={c.title} subtitle={`${c.code} · Course management`} backHref={`/${user.segment}/courses`} action={actions?.(c)} />
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <div className="space-y-5 lg:col-span-2">
                <Card className="p-5">
                  <div className="flex items-start gap-4">
                    <span className={cn("flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl [&_svg]:h-7 [&_svg]:w-7", tone.bg, tone.text)}>
                      <CourseIcon icon={c.icon} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-semibold text-ink">{c.title}</h2>
                        <StatusBadge status={c.status} />
                      </div>
                      <p className="mt-1 text-sm leading-relaxed text-muted">{c.description || "No description yet."}</p>
                      {c.teachers.length ? <p className="mt-1.5 text-xs text-ink-soft">Taught by {c.teachers.map((t) => t.fullName).join(", ")}</p> : null}
                    </div>
                  </div>
                  <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {stats.map(({ label, value, icon: Icon }) => (
                      <div key={label} className="rounded-xl bg-background p-3">
                        <Icon className="h-4 w-4 text-primary" />
                        <p className="mt-2 text-lg font-bold text-ink">{value}</p>
                        <p className="text-[11px] font-medium text-muted">{label}</p>
                      </div>
                    ))}
                  </div>
                  {c.averageProgress !== undefined ? (
                    <div className="mt-4">
                      <div className="mb-1.5 flex justify-between text-xs">
                        <span className="text-muted">Average student progress</span>
                        <span className={cn("font-semibold", tone.text)}>{avg}%</span>
                      </div>
                      <ProgressBar value={avg} barClassName={tone.bar} className="bg-[#f1f1f7]" label="Average progress" />
                    </div>
                  ) : null}
                </Card>

                <TabLinks
                  tabs={[
                    { label: "Content", href: base, active: current === "content", count: lessonCount },
                    { label: "Students", href: `${base}?tab=students`, active: current === "students", count: c.counts.students },
                  ]}
                />

                {current === "content" ? (
                  <div className="space-y-4">
                    {c.modules.length === 0 ? <EmptyState icon={<Layers />} title="No modules yet" description="Add a module, then add lessons to it." /> : null}
                    {c.modules.map((m, i) => (
                      <ModuleCard key={m.id} courseId={c.id} module={m} index={i} count={c.modules.length} base={base} />
                    ))}
                    <AddModule courseId={c.id} />
                  </div>
                ) : (
                  <CourseStudents courseId={c.id} />
                )}
              </div>
              <div className="space-y-5">
                {aside?.(c)}
                <Card className="p-5">
                  <p className="text-sm font-semibold text-ink">Quick links</p>
                  <div className="mt-3 grid gap-2 text-[13px] font-medium">
                    {[
                      ["Assignments", `/${user.segment}/assignments?course=${c.id}`, c.counts.assignments],
                      ["Live classes", `/${user.segment}/live-classes?course=${c.id}`, c.counts.liveClasses],
                      ["Resources", `/${user.segment}/resources?course=${c.id}`, c.counts.resources],
                      ["Gradebook", `/${user.segment}/grades?course=${c.id}`, null],
                      ["Attendance", `/${user.segment}/attendance?course=${c.id}`, null],
                    ].map(([label, href, count]) => (
                      <Link key={label as string} to={href as string} className="flex items-center justify-between rounded-xl border border-line px-3.5 py-2.5 text-ink hover:bg-primary-50">
                        {label}
                        {count != null ? <span className="text-xs text-muted">{count}</span> : null}
                      </Link>
                    ))}
                  </div>
                </Card>
              </div>
            </div>
          </>
        );
      }}
    </QueryState>
  );
}

interface EditableLesson {
  id: string;
  moduleId: string;
  title: string;
  description: string | null;
  content: string | null;
  videoUrl: string | null;
  videoFileId: string | null;
  duration: number;
  published: boolean;
  isRequired: boolean;
  resources: { fileId: string | null; file: UploadedFile | null }[];
}

function LessonForm({ course, modules, lesson, moduleId }: { course: CourseDetail; modules: CourseModule[]; lesson?: EditableLesson; moduleId: string }) {
  const navigate = useNavigate();
  const { user } = useShell();
  const qc = useQueryClient();
  const back = `/${user.segment}/courses/${course.id}`;
  const [mode, setMode] = useState<"upload" | "link">(lesson?.videoUrl && !lesson.videoFileId ? "link" : "upload");
  const [video, setVideo] = useState<UploadedFile[]>(
    lesson?.videoFileId ? [{ id: lesson.videoFileId, originalName: "Current lesson video", size: 0, mimeType: "video/mp4" }] : [],
  );
  const [resources, setResources] = useState<UploadedFile[]>(lesson?.resources.flatMap((r) => (r.file ? [r.file] : [])) ?? []);
  const save = useMutation({
    mutationFn: ({ moduleId: target, ...body }: Record<string, unknown> & { moduleId: string }) =>
      lesson ? api.content.updateLesson(lesson.id, { ...body, moduleId: target }) : api.content.addLesson(target, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["courses"] });
      qc.invalidateQueries({ queryKey: ["lessons"] });
      navigate(back);
    },
  });
  const errors = fieldErrors(save.error);

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        const d = new FormData(e.currentTarget);
        const url = String(d.get("videoUrl") ?? "").trim();
        save.mutate({
          moduleId: String(d.get("moduleId")),
          title: String(d.get("title") ?? ""),
          description: String(d.get("description") ?? "") || null,
          content: String(d.get("content") ?? "") || null,
          duration: Math.round(Number(d.get("duration") ?? 0) * 60),
          videoFileId: mode === "upload" ? (video[0]?.id ?? null) : null,
          videoUrl: mode === "link" ? url || null : null,
          published: d.get("published") === "on",
          isRequired: d.get("isRequired") === "on",
          resourceFileIds: resources.map((r) => r.id),
        });
      }}
    >
      <FormMessage state={save.isError ? { ok: false, message: Object.keys(errors).length ? "Please correct the highlighted fields." : errorMessage(save.error) } : null} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field label="Lesson title" htmlFor="title" errors={errors.title} className="sm:col-span-2">
          <Input id="title" name="title" required maxLength={160} defaultValue={lesson?.title} />
        </Field>
        <Field label="Duration (minutes)" htmlFor="duration" errors={errors.duration}>
          <Input id="duration" name="duration" type="number" min={0} max={600} required defaultValue={lesson ? minutes(lesson.duration) : 30} />
        </Field>
      </div>
      <Field label="Module" htmlFor="moduleId" errors={errors.moduleId}>
        <Select id="moduleId" name="moduleId" defaultValue={lesson?.moduleId ?? moduleId} required>
          {modules.map((m, i) => (
            <option key={m.id} value={m.id}>
              Module {i + 1}: {m.title}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Summary" htmlFor="description" errors={errors.description}>
        <Input id="description" name="description" maxLength={2000} defaultValue={lesson?.description ?? ""} placeholder="One line shown in the lesson list" />
      </Field>
      <div>
        <p className="mb-1.5 text-sm font-medium text-ink">Video</p>
        <div className="mb-3 inline-flex rounded-xl border border-line bg-background p-1 text-[13px] font-semibold">
          {(["upload", "link"] as const).map((m) => (
            <button key={m} type="button" onClick={() => setMode(m)} className={cn("rounded-lg px-3.5 py-1.5", mode === m ? "bg-card text-primary shadow-card" : "text-muted")}>
              {m === "upload" ? "Upload video" : "YouTube / Vimeo / URL"}
            </button>
          ))}
        </div>
        {mode === "upload" ? (
          <FileUpload purpose="LESSON_VIDEO" courseId={course.id} value={video} onChange={setVideo} label="Upload a lesson video" hint="MP4 or WebM" />
        ) : (
          <Field htmlFor="videoUrl" errors={errors.videoUrl}>
            <Input id="videoUrl" name="videoUrl" type="url" placeholder="https://www.youtube.com/watch?v=…" defaultValue={lesson?.videoFileId ? "" : (lesson?.videoUrl ?? "")} />
          </Field>
        )}
        {errors.videoFileId ? <p className="mt-1 text-xs text-danger">{errors.videoFileId}</p> : null}
      </div>
      <Field label="Lesson content" htmlFor="content" hint="Plain text — blank lines start a new paragraph." errors={errors.content}>
        <Textarea id="content" name="content" rows={10} maxLength={50_000} defaultValue={lesson?.content ?? ""} />
      </Field>
      <div>
        <p className="mb-1.5 text-sm font-medium text-ink">Lesson resources</p>
        <FileUpload purpose="LESSON_RESOURCE" courseId={course.id} value={resources} onChange={setResources} multiple label="Attach handouts or slides" />
        {errors.resourceFileIds ? <p className="mt-1 text-xs text-danger">{errors.resourceFileIds}</p> : null}
      </div>
      <div className="divide-y divide-line/70 rounded-xl border border-line/70 px-4">
        <Toggle name="published" label="Published" description="Students can open published lessons in visible modules." defaultChecked={lesson?.published ?? false} />
        <Toggle name="isRequired" label="Required" description="Required lessons count towards course progress." defaultChecked={lesson?.isRequired ?? true} />
      </div>
      <div className="flex flex-wrap gap-3">
        <SubmitButton pending={save.isPending} pendingLabel="Saving…">
          {lesson ? "Save lesson" : "Create lesson"}
        </SubmitButton>
        <ButtonLink to={back} variant="outline">
          Cancel
        </ButtonLink>
      </div>
    </form>
  );
}

export function LessonEditorPage() {
  const { courseId = "", lessonId } = useParams();
  const [params] = useSearchParams();
  const { user } = useShell();
  const course = useQuery({ queryKey: ["courses", courseId], queryFn: () => api.courses.get(courseId) });
  const lesson = useQuery({
    queryKey: ["lessons", lessonId, "edit"],
    queryFn: () => api.content.lesson(lessonId!) as unknown as Promise<EditableLesson>,
    enabled: Boolean(lessonId),
  });
  const back = `/${user.segment}/courses/${courseId}`;
  return (
    <QueryState query={course}>
      {(c) => {
        if (!c.modules.length) {
          return (
            <>
              <PageHeader title="New Lesson" backHref={back} />
              <EmptyState icon={<Layers />} title="Add a module first" description="Lessons live inside modules." action={<ButtonLink to={back}>Back to course</ButtonLink>} />
            </>
          );
        }
        const requested = params.get("module");
        const moduleId = c.modules.some((m) => m.id === requested) ? requested! : c.modules[c.modules.length - 1].id;
        return (
          <>
            <PageHeader title={lessonId ? "Edit Lesson" : "New Lesson"} subtitle={c.title} backHref={back} />
            <Card className="max-w-3xl p-5 sm:p-6">
              {lessonId ? (
                <QueryState query={lesson}>{(l) => <LessonForm course={c} modules={c.modules} lesson={l} moduleId={l.moduleId} />}</QueryState>
              ) : (
                <LessonForm course={c} modules={c.modules} moduleId={moduleId} />
              )}
            </Card>
          </>
        );
      }}
    </QueryState>
  );
}
