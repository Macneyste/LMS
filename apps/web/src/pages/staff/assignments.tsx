import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, ClipboardList, FilePlus2, History, Inbox, Pencil, Send, Undo2, Users } from "lucide-react";
import { PRIORITIES } from "@learnova/constants";
import type { Assignment, SubmissionRow } from "@learnova/shared-types";
import { CourseIcon } from "@/components/icons";
import { Fab } from "@/components/layout/fab";
import { PageHeader } from "@/components/layout/page-header";
import { useShell } from "@/components/layout/shell-context";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FileLink, FileUpload, type UploadedFile } from "@/components/ui/file-upload";
import { Field, Input, Select, Textarea, Toggle } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import { IconBox } from "@/components/ui/icon-box";
import { QueryState } from "@/components/ui/query-state";
import { SubmitButton } from "@/components/ui/submit-button";
import { TabLinks } from "@/components/ui/tabs";
import { api, errorMessage, fieldErrors } from "@/lib/api";
import { formatDateTime, isoToLocalInput, localInputToIso, relativeTime, shiftDateKey, todayKey } from "@/lib/dates";
import { useNow } from "@/lib/use-now";
import { cn, humanize, priorityStyle } from "@/lib/utils";

const TABS = [
  { value: "upcoming", label: "Upcoming" },
  { value: "past", label: "Past Due" },
  { value: "review", label: "To Review" },
  { value: "drafts", label: "Drafts" },
] as const;
type Tab = (typeof TABS)[number]["value"];

export function useManagedCourses() {
  return useQuery({ queryKey: ["courses", "options"], queryFn: () => api.courses.list({ pageSize: 100 }), select: (p) => p.data });
}

export function CourseChips({ selected, hrefFor }: { selected?: string; hrefFor: (courseId?: string) => string }) {
  const courses = useManagedCourses();
  return (
    <div className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1">
      {[{ id: undefined as string | undefined, code: "All" }, ...(courses.data ?? []).map((c) => ({ id: c.id as string | undefined, code: c.code }))].map((c) => (
        <Link
          key={c.id ?? "all"}
          to={hrefFor(c.id)}
          preventScrollReset
          className={cn(
            "shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold",
            selected === c.id ? "bg-primary text-white" : "border border-line bg-card text-ink-soft hover:border-primary/40",
          )}
        >
          {c.code}
        </Link>
      ))}
    </div>
  );
}

function AssignmentRow({ a, href, timeZone }: { a: Assignment; href: string; timeZone: string }) {
  const p = priorityStyle(a.priority);
  const stats = a.stats ?? { students: 0, submitted: 0, graded: 0 };
  const toReview = stats.submitted - stats.graded;
  return (
    <Link to={href} className="flex gap-3.5 rounded-2xl border border-line/70 bg-card p-4 shadow-card hover:border-primary/30">
      <IconBox tone={a.course.color}>
        <CourseIcon icon={a.course.icon} />
      </IconBox>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="truncate text-sm font-semibold text-ink">{a.title}</p>
          {a.status === "DRAFT" ? (
            <Badge tone="orange">Draft</Badge>
          ) : a.status === "CLOSED" ? (
            <Badge tone="gray">Closed</Badge>
          ) : (
            <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold", p.bg, p.text)}>{p.label.replace(" Priority", "")}</span>
          )}
        </div>
        <p className="mt-0.5 flex items-center gap-1 text-xs text-muted">
          <CalendarClock className="h-3 w-3" /> {a.course.code} · Due {formatDateTime(a.dueDate, timeZone)}
        </p>
        <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs">
          <span className="text-ink-soft">
            <b className="text-ink">{stats.submitted}</b>/{stats.students} submitted
          </span>
          <span className="text-ink-soft">
            <b className="text-ink">{stats.graded}</b> graded
          </span>
          {toReview > 0 ? <span className="font-semibold text-warning-600">{toReview} to review</span> : null}
        </div>
      </div>
    </Link>
  );
}

export function StaffAssignmentsPage() {
  const { user } = useShell();
  const [params] = useSearchParams();
  const tab: Tab = TABS.find((t) => t.value === params.get("tab"))?.value ?? "upcoming";
  const course = params.get("course") ?? undefined;
  const base = `/${user.segment}/assignments`;
  const now = useNow();
  const list = useQuery({ queryKey: ["assignments", "staff", course], queryFn: () => api.assignments.list({ courseId: course, pageSize: 100 }), select: (p) => p.data });
  const review = useQuery({ queryKey: ["submissions", "review", course], queryFn: () => api.submissions.list({ courseId: course, pageSize: 100 }) });
  const href = (extra: Record<string, string | undefined>) => {
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries({ tab, course, ...extra })) if (v) next.set(k, v);
    return `${base}?${next}`;
  };

  return (
    <>
      <PageHeader
        title="Assignments"
        subtitle="Create assignments, review submissions and give feedback"
        backHref={`/${user.segment}/dashboard`}
        action={
          <ButtonLink to={`${base}/new${course ? `?course=${course}` : ""}`} size="sm">
            <FilePlus2 className="h-4 w-4" /> New assignment
          </ButtonLink>
        }
      />
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <TabLinks
          full
          className="lg:inline-flex lg:w-auto"
          tabs={TABS.map((t) => ({ label: t.label, href: href({ tab: t.value }), active: t.value === tab, count: t.value === "review" ? review.data?.meta.total : undefined }))}
        />
        <CourseChips selected={course} hrefFor={(id) => href({ course: id ?? "" })} />
      </div>

      {tab === "review" ? (
        <QueryState query={review}>
          {(page) =>
            page.data.length === 0 ? (
              <EmptyState icon={<Inbox />} title="Nothing to review" description="New submissions will appear here." />
            ) : (
              <Card className="divide-y divide-line/70 p-2">
                {page.data.map((s) => (
                  <Link key={s.id} to={`${base}/${s.assignment.id}?submission=${s.id}`} className="flex items-center gap-3 rounded-xl p-3 hover:bg-primary-50/60">
                    <Avatar name={s.student.fullName} src={s.student.avatarUrl} size={40} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink">{s.student.fullName}</p>
                      <p className="truncate text-xs text-muted">
                        {s.assignment.title} · {s.course.code}
                        {s.attemptNumber > 1 ? ` · attempt ${s.attemptNumber}` : ""}
                      </p>
                    </div>
                    {s.submittedAt ? (
                      <span className={cn("text-xs", s.isLate ? "font-medium text-danger" : "text-muted")}>
                        {s.isLate ? "Late · " : ""}
                        {relativeTime(s.submittedAt)}
                      </span>
                    ) : null}
                  </Link>
                ))}
              </Card>
            )
          }
        </QueryState>
      ) : (
        <QueryState query={list}>
          {(rows) => {
            const shown =
              tab === "drafts"
                ? rows.filter((a) => a.status === "DRAFT")
                : tab === "upcoming"
                  ? rows.filter((a) => a.status !== "DRAFT" && new Date(a.dueDate).getTime() >= now)
                  : rows.filter((a) => a.status !== "DRAFT" && new Date(a.dueDate).getTime() < now).reverse();
            if (!shown.length) {
              return <EmptyState icon={<ClipboardList />} title={tab === "drafts" ? "No drafts" : tab === "upcoming" ? "No upcoming assignments" : "No past assignments"} />;
            }
            return (
              <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                {shown.map((a) => (
                  <li key={a.id}>
                    <AssignmentRow a={a} href={`${base}/${a.id}`} timeZone={user.timeZone} />
                  </li>
                ))}
              </ul>
            );
          }}
        </QueryState>
      )}
      <Fab href={`${base}/new`} label="New assignment" />
    </>
  );
}

function AssignmentForm({ existing, defaultCourse }: { existing?: Assignment; defaultCourse?: string }) {
  const { user } = useShell();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const courses = useManagedCourses();
  const tz = user.timeZone;
  const base = `/${user.segment}/assignments`;
  const cancel = existing ? `${base}/${existing.id}` : base;
  const [files, setFiles] = useState<UploadedFile[]>(existing?.attachments ?? []);
  const [courseId, setCourseId] = useState(existing?.courseId ?? defaultCourse ?? "");
  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) => (existing ? api.assignments.update(existing.id, body) : api.assignments.create(body)),
    onSuccess: (saved) => {
      qc.invalidateQueries({ queryKey: ["assignments"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      qc.invalidateQueries({ queryKey: ["calendar"] });
      navigate(`${base}/${saved.id}`);
    },
  });
  const errors = fieldErrors(save.error);
  const list = courses.data ?? [];
  const selected = courseId || list[0]?.id || "";

  if (courses.isSuccess && !list.length) return <p className="text-sm text-muted">You need an assigned course before creating assignments.</p>;

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        const d = new FormData(e.currentTarget);
        const body: Record<string, unknown> = {
          title: String(d.get("title") ?? ""),
          description: String(d.get("description") ?? "") || null,
          instructions: String(d.get("instructions") ?? "") || null,
          priority: String(d.get("priority")),
          maximumMarks: Number(d.get("maximumMarks")),
          dueDate: localInputToIso(String(d.get("dueDate") ?? ""), tz),
          allowLateSubmission: d.get("allowLateSubmission") === "on",
          attachmentFileIds: files.map((f) => f.id),
        };
        if (existing) body.status = String(d.get("status"));
        else Object.assign(body, { courseId: selected, publish: d.get("publish") === "on" });
        save.mutate(body);
      }}
    >
      <FormMessage state={save.isError ? { ok: false, message: Object.keys(errors).length ? "Please correct the highlighted fields." : errorMessage(save.error) } : null} />
      <Field label="Course" htmlFor="courseId" errors={errors.courseId}>
        <Select id="courseId" value={selected} onChange={(e) => setCourseId(e.target.value)} disabled={Boolean(existing)}>
          {list.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Title" htmlFor="title" errors={errors.title}>
        <Input id="title" name="title" required minLength={2} maxLength={160} defaultValue={existing?.title} placeholder="e.g. DSA Module 3 Assignment" />
      </Field>
      <Field label="Summary" htmlFor="description" errors={errors.description}>
        <Textarea id="description" name="description" rows={3} maxLength={5000} defaultValue={existing?.description ?? ""} />
      </Field>
      <Field label="Instructions" htmlFor="instructions" errors={errors.instructions}>
        <Textarea id="instructions" name="instructions" rows={6} maxLength={20_000} defaultValue={existing?.instructions ?? ""} />
      </Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field label="Due" htmlFor="dueDate" errors={errors.dueDate}>
          <Input id="dueDate" name="dueDate" type="datetime-local" required defaultValue={existing ? isoToLocalInput(existing.dueDate, tz) : `${shiftDateKey(todayKey(tz), 7)}T23:59`} />
        </Field>
        <Field label="Priority" htmlFor="priority" errors={errors.priority}>
          <Select id="priority" name="priority" defaultValue={existing?.priority ?? "MEDIUM"}>
            {[...PRIORITIES].reverse().map((p) => (
              <option key={p} value={p}>
                {humanize(p)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Maximum marks" htmlFor="maximumMarks" errors={errors.maximumMarks}>
          <Input id="maximumMarks" name="maximumMarks" type="number" min={1} max={1000} step="0.5" required defaultValue={existing?.maximumMarks ?? 100} />
        </Field>
      </div>
      <Field label="Attachments" hint="Optional brief, template or dataset." errors={errors.attachmentFileIds}>
        <FileUpload key={selected} purpose="ASSIGNMENT_ATTACHMENT" courseId={selected} value={files} onChange={setFiles} multiple />
      </Field>
      <div className="divide-y divide-line/70 rounded-xl border border-line/70 px-4">
        <Toggle name="allowLateSubmission" label="Accept late submissions" description="Late work is flagged on the submission." defaultChecked={existing?.allowLateSubmission ?? false} />
        {existing ? (
          <div className="flex items-center justify-between gap-4 py-3.5">
            <span className="text-sm font-medium text-ink">Status</span>
            <Select name="status" defaultValue={existing.status} className="max-w-[180px]" aria-label="Status">
              <option value="DRAFT">Draft</option>
              <option value="PUBLISHED">Published</option>
              <option value="CLOSED">Closed</option>
            </Select>
          </div>
        ) : (
          <Toggle name="publish" label="Publish now" description="Students are notified when an assignment is published." defaultChecked />
        )}
      </div>
      <div className="flex flex-wrap gap-3">
        <SubmitButton pending={save.isPending} pendingLabel="Saving…">
          {existing ? "Save changes" : "Create assignment"}
        </SubmitButton>
        <ButtonLink to={cancel} variant="outline">
          Cancel
        </ButtonLink>
      </div>
    </form>
  );
}

export function AssignmentEditorPage() {
  const { assignmentId } = useParams();
  const [params] = useSearchParams();
  const { user } = useShell();
  const base = `/${user.segment}/assignments`;
  const existing = useQuery({ queryKey: ["assignments", assignmentId], queryFn: () => api.assignments.get(assignmentId!), enabled: Boolean(assignmentId) });
  return (
    <>
      <PageHeader title={assignmentId ? "Edit Assignment" : "New Assignment"} backHref={assignmentId ? `${base}/${assignmentId}` : base} />
      <Card className="max-w-3xl p-5 sm:p-6">
        {assignmentId ? (
          <QueryState query={existing}>{(a) => <AssignmentForm existing={a} />}</QueryState>
        ) : (
          <AssignmentForm defaultCourse={params.get("course") ?? undefined} />
        )}
      </Card>
    </>
  );
}

const stateBadge: Record<SubmissionRow["state"], { label: string; tone: "gray" | "orange" | "blue" | "green" | "red" }> = {
  NOT_SUBMITTED: { label: "Not submitted", tone: "gray" },
  MISSING: { label: "Missing", tone: "red" },
  DRAFT: { label: "Draft", tone: "gray" },
  SUBMITTED: { label: "Submitted", tone: "blue" },
  RETURNED: { label: "Returned", tone: "orange" },
  GRADED: { label: "Graded", tone: "green" },
};

interface HistoryEntry {
  id: string;
  previousMarks: number | null;
  newMarks: number;
  newLetter: string;
  action: string;
  reason: string | null;
  createdAt: string;
}

function GradingPanel({ submissionId, assignment }: { submissionId: string; assignment: Assignment }) {
  const { user } = useShell();
  const qc = useQueryClient();
  const sub = useQuery({ queryKey: ["submissions", submissionId], queryFn: () => api.submissions.get(submissionId) });
  const [marks, setMarks] = useState<string | null>(null);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["submissions"] });
    qc.invalidateQueries({ queryKey: ["assignments"] });
    qc.invalidateQueries({ queryKey: ["grades"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
  };
  const grade = useMutation({ mutationFn: (body: { marks: number; feedback: string | null; publish: boolean }) => api.submissions.grade(submissionId, body), onSuccess: refresh });
  const giveBack = useMutation({ mutationFn: (feedback: string) => api.submissions.feedback(submissionId, { feedback, returnForRevision: true }), onSuccess: refresh });
  const errors = fieldErrors(grade.error);

  return (
    <Card id="grading" className="p-5 sm:p-6">
      <QueryState query={sub}>
        {(s) => {
          const g = s.grade as (typeof s.grade & { history?: HistoryEntry[] }) | null;
          const value = marks ?? (g ? String(g.marks) : "");
          const pct = value === "" ? null : Math.round((Number(value) / assignment.maximumMarks) * 100);
          return (
            <>
              <div className="flex items-center gap-3">
                <Avatar name={s.student.fullName} src={s.student.avatarUrl} size={44} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-ink">{s.student.fullName}</p>
                  <p className="text-xs text-muted">
                    {s.submittedAt ? `Submitted ${formatDateTime(s.submittedAt, user.timeZone)}` : "Not submitted yet"}
                    {s.isLate ? <span className="font-semibold text-danger"> · Late</span> : null}
                    {s.attemptNumber > 1 ? ` · attempt ${s.attemptNumber}` : ""}
                  </p>
                </div>
                <Badge tone={stateBadge[s.status].tone}>{stateBadge[s.status].label}</Badge>
              </div>
              <div className="mt-4 rounded-xl bg-background p-4">
                {s.answerText ? <p className="whitespace-pre-line text-sm leading-relaxed text-ink">{s.answerText}</p> : <p className="text-sm text-muted">No written answer.</p>}
                {s.attachments?.length ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {s.attachments.map((f) => (
                      <FileLink key={f.id} file={f} />
                    ))}
                  </div>
                ) : null}
              </div>
              {s.status === "DRAFT" || s.status === "RETURNED" ? (
                <p className="mt-4 text-sm text-muted">
                  {s.status === "RETURNED" ? `Returned for revision${s.returnNote ? `: “${s.returnNote}”` : "."}` : `This work is still a draft (${s.progressPercentage}% done).`} You can grade it once it is submitted.
                </p>
              ) : (
                <form
                  className="mt-5 space-y-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const d = new FormData(e.currentTarget);
                    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
                    grade.mutate({ marks: Number(value), feedback: String(d.get("feedback") ?? "") || null, publish: submitter?.value === "publish" || Boolean(g?.publishedAt) });
                  }}
                >
                  <FormMessage
                    state={
                      grade.isError
                        ? { ok: false, message: errors.marks ?? errorMessage(grade.error) }
                        : grade.isSuccess
                          ? { ok: true, message: grade.data.publishedAt ? "Grade saved and shared with the student." : "Grade saved. Publish it when you are ready." }
                          : giveBack.isError
                            ? { ok: false, message: errorMessage(giveBack.error) }
                            : null
                    }
                  />
                  <Field label={`Marks (out of ${assignment.maximumMarks})`} htmlFor="marks" errors={errors.marks}>
                    <div className="flex items-center gap-3">
                      <Input id="marks" type="number" min={0} max={assignment.maximumMarks} step="0.5" required value={value} onChange={(e) => setMarks(e.target.value)} className="max-w-[140px]" />
                      {pct != null && !Number.isNaN(pct) ? <span className="text-sm font-semibold text-primary">{pct}%</span> : null}
                      {g ? <Badge tone={g.publishedAt ? "green" : "orange"}>{g.publishedAt ? `${g.gradeLetter} · Published` : `${g.gradeLetter} · Not published`}</Badge> : null}
                    </div>
                  </Field>
                  <Field label="Feedback" htmlFor="feedback" errors={errors.feedback}>
                    <Textarea id="feedback" name="feedback" rows={5} maxLength={5000} defaultValue={g?.feedback ?? ""} placeholder="What went well, and what to improve…" />
                  </Field>
                  <div className="flex flex-wrap gap-2">
                    {g?.publishedAt ? (
                      <SubmitButton pending={grade.isPending} pendingLabel="Saving…" value="save">
                        Update grade
                      </SubmitButton>
                    ) : (
                      <>
                        <SubmitButton pending={grade.isPending} pendingLabel="Saving…" value="publish">
                          <Send className="h-4 w-4" /> Save &amp; publish
                        </SubmitButton>
                        <Button type="submit" variant="outline" value="save" disabled={grade.isPending}>
                          Save draft grade
                        </Button>
                      </>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={giveBack.isPending}
                      onClick={(e) => {
                        const form = e.currentTarget.form;
                        const text = String(new FormData(form!).get("feedback") ?? "").trim() || window.prompt("What should the student revise?")?.trim();
                        if (text && window.confirm("Return this submission to the student for revision?")) giveBack.mutate(text);
                      }}
                    >
                      <Undo2 className="h-4 w-4" /> Return for revision
                    </Button>
                  </div>
                </form>
              )}
              {g?.history?.length ? (
                <div className="mt-6 border-t border-line/70 pt-4">
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
                    <History className="h-3.5 w-3.5" /> Grade history
                  </p>
                  <ul className="space-y-1.5 text-xs text-ink-soft">
                    {g.history.map((h) => (
                      <li key={h.id}>
                        {humanize(h.action)}: {h.previousMarks != null ? `${h.previousMarks} → ` : ""}
                        {h.newMarks} ({h.newLetter}){h.reason ? ` · ${h.reason}` : ""} · {relativeTime(h.createdAt)}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </>
          );
        }}
      </QueryState>
    </Card>
  );
}

export function StaffAssignmentDetailPage() {
  const { assignmentId = "" } = useParams();
  const [params] = useSearchParams();
  const { user } = useShell();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const submissionId = params.get("submission");
  const base = `/${user.segment}/assignments`;
  const assignment = useQuery({ queryKey: ["assignments", assignmentId], queryFn: () => api.assignments.get(assignmentId) });
  const rows = useQuery({ queryKey: ["submissions", "assignment", assignmentId], queryFn: () => api.assignments.submissions(assignmentId, { pageSize: 100 }), select: (p) => p.data });
  const publishAll = useMutation({
    mutationFn: () => api.assignments.publishGrades(assignmentId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["submissions"] });
      qc.invalidateQueries({ queryKey: ["grades"] });
    },
  });
  const remove = useMutation({
    mutationFn: () => api.assignments.remove(assignmentId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["assignments"] });
      navigate(base, { replace: true });
    },
  });

  return (
    <QueryState query={assignment}>
      {(a) => {
        const p = priorityStyle(a.priority);
        const list = rows.data ?? [];
        const graded = list.filter((r) => r.grade);
        const unpublished = graded.filter((r) => !r.grade!.publishedAt).length;
        const avg = graded.length ? Math.round(graded.reduce((t, r) => t + r.grade!.percentage, 0) / graded.length) : null;
        const handedIn = list.filter((r) => r.submission && r.submission.status !== "DRAFT").length;
        return (
          <>
            <PageHeader
              title={a.title}
              subtitle={a.course.title}
              backHref={base}
              action={
                <ButtonLink to={`${base}/${a.id}/edit`} variant="outline" size="sm">
                  <Pencil className="h-4 w-4" /> Edit
                </ButtonLink>
              }
            />
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <div className="space-y-5 lg:col-span-2">
                <Card className="p-5 sm:p-6">
                  <div className="flex flex-wrap items-center gap-2">
                    {a.status !== "PUBLISHED" ? <Badge tone={a.status === "DRAFT" ? "orange" : "gray"}>{humanize(a.status)}</Badge> : null}
                    <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-semibold", p.bg, p.text)}>{p.label}</span>
                    <Badge tone="gray">{a.maximumMarks} marks</Badge>
                    <span className="flex items-center gap-1 text-xs text-muted">
                      <CalendarClock className="h-3.5 w-3.5" /> Due {formatDateTime(a.dueDate, user.timeZone)}
                      {a.allowLateSubmission ? " · late work accepted" : ""}
                    </span>
                  </div>
                  {a.description ? <p className="mt-4 text-sm font-medium leading-relaxed text-ink">{a.description}</p> : null}
                  {a.instructions ? <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-ink-soft">{a.instructions}</p> : null}
                  {a.attachments?.length ? (
                    <div className="mt-4 flex flex-wrap gap-2">
                      {a.attachments.map((f) => (
                        <FileLink key={f.id} file={f} />
                      ))}
                    </div>
                  ) : null}
                  <div className="mt-5 grid grid-cols-3 gap-3">
                    {[
                      { label: "Submitted", value: `${handedIn}/${list.length}` },
                      { label: "Graded", value: graded.length },
                      { label: "Average", value: avg == null ? "—" : `${avg}%` },
                    ].map((s) => (
                      <div key={s.label} className="rounded-xl bg-background p-3 text-center">
                        <p className="text-lg font-bold text-ink">{s.value}</p>
                        <p className="text-[11px] font-medium text-muted">{s.label}</p>
                      </div>
                    ))}
                  </div>
                  {unpublished ? (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/30 bg-warning-light/60 p-3">
                      <p className="text-[13px] text-ink">
                        {unpublished} grade{unpublished === 1 ? " is" : "s are"} not visible to students yet.
                      </p>
                      <Button size="sm" onClick={() => publishAll.mutate()} disabled={publishAll.isPending}>
                        <Send className="h-4 w-4" /> Publish grades
                      </Button>
                    </div>
                  ) : null}
                </Card>
                {submissionId ? <GradingPanel key={submissionId} submissionId={submissionId} assignment={a} /> : null}
              </div>

              <div className="space-y-5">
                <Card className="p-2">
                  <div className="px-3 pb-2 pt-3">
                    <CardHeader
                      title="Students"
                      action={
                        <span className="flex items-center gap-1 text-xs text-muted">
                          <Users className="h-3.5 w-3.5" /> {list.length}
                        </span>
                      }
                    />
                  </div>
                  <QueryState query={rows}>
                    {(items) =>
                      items.length === 0 ? (
                        <p className="p-4 text-sm text-muted">No students enrolled.</p>
                      ) : (
                        <ul className="max-h-[560px] divide-y divide-line/70 overflow-y-auto">
                          {items.map((r) => {
                            const badge = stateBadge[r.state];
                            const content = (
                              <>
                                <Avatar name={r.student.fullName} src={r.student.avatarUrl} size={34} />
                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-[13px] font-semibold text-ink">{r.student.fullName}</p>
                                  <span className="mt-0.5 flex items-center gap-1.5">
                                    <Badge tone={badge.tone}>{badge.label}</Badge>
                                    {r.submission?.isLate ? <span className="text-[11px] font-medium text-danger">Late</span> : null}
                                  </span>
                                </div>
                                {r.grade ? (
                                  <span className="text-right text-xs">
                                    <b className="block text-ink">
                                      {r.grade.marks}/{a.maximumMarks}
                                    </b>
                                    <span className={r.grade.publishedAt ? "text-primary" : "text-warning-600"}>{r.grade.gradeLetter}</span>
                                  </span>
                                ) : null}
                              </>
                            );
                            return (
                              <li key={r.student.id}>
                                {r.submission ? (
                                  <Link
                                    to={`${base}/${a.id}?submission=${r.submission.id}`}
                                    preventScrollReset
                                    className={cn("flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-primary-50/60", submissionId === r.submission.id && "bg-primary-50")}
                                  >
                                    {content}
                                  </Link>
                                ) : (
                                  <div className="flex items-center gap-3 px-3 py-2.5 opacity-70">{content}</div>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      )
                    }
                  </QueryState>
                </Card>
                <Card className="p-5">
                  <p className="mb-2 text-sm font-semibold text-ink">Danger zone</p>
                  <p className="mb-3 text-xs text-muted">Assignments with submissions cannot be deleted; close them instead so academic records are kept.</p>
                  {remove.isError ? <p className="mb-2 text-xs text-danger">{errorMessage(remove.error)}</p> : null}
                  <Button variant="danger" size="sm" disabled={remove.isPending} onClick={() => window.confirm("Delete this assignment?") && remove.mutate()}>
                    Delete assignment
                  </Button>
                </Card>
              </div>
            </div>
          </>
        );
      }}
    </QueryState>
  );
}
