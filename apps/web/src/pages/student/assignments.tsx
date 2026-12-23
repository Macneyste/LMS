import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Award, CalendarClock, ClipboardList, FileText, RotateCcw } from "lucide-react";
import type { Assignment, Submission } from "@learnova/shared-types";
import { CourseIcon } from "@/components/icons";
import { PageHeader } from "@/components/layout/page-header";
import { useShell } from "@/components/layout/shell-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FileLink, FileUpload, type UploadedFile } from "@/components/ui/file-upload";
import { Field, Textarea } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import { IconBox } from "@/components/ui/icon-box";
import { ProgressBar } from "@/components/ui/progress-bar";
import { QueryState } from "@/components/ui/query-state";
import { Spinner } from "@/components/ui/spinner";
import { TabLinks } from "@/components/ui/tabs";
import { api, errorMessage } from "@/lib/api";
import { daysUntil, formatDate, formatDateTime } from "@/lib/dates";
import { cn, priorityStyle, shortTeacherName } from "@/lib/utils";

const TABS = ["pending", "submitted", "graded"] as const;
type Tab = (typeof TABS)[number];

export function AssignmentCard({ assignment: a, href, timeZone, tab }: { assignment: Assignment; href: string; timeZone: string; tab: Tab }) {
  const p = priorityStyle(a.priority);
  const s = a.submission;
  const grade = s?.grade && s.grade.publishedAt ? s.grade : null;
  const progress = tab === "graded" ? undefined : s?.progressPercentage ?? 0;
  const overdue = daysUntil(a.dueDate, timeZone) < 0 && tab === "pending";
  return (
    <Link to={href} className="block rounded-2xl border border-line/70 bg-card p-4 shadow-card transition-shadow hover:shadow-pop">
      <div className="flex items-start gap-3.5">
        <IconBox tone={a.course.color}>
          <CourseIcon icon={a.course.icon} />
        </IconBox>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="truncate text-sm font-semibold text-ink">{a.title}</p>
            {grade ? (
              <span className="shrink-0 rounded-lg bg-success-light px-2 py-0.5 text-xs font-bold text-success-600">{grade.gradeLetter}</span>
            ) : progress != null ? (
              <span className="shrink-0 text-[13px] font-semibold text-primary">{progress}%</span>
            ) : null}
          </div>
          <p className="truncate text-xs text-muted">{a.course.title}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className={cn("inline-flex items-center gap-1", overdue ? "font-semibold text-danger" : "text-muted")}>
              <CalendarClock className="h-3.5 w-3.5" />
              Due: {formatDate(a.dueDate, timeZone)}
              {overdue ? " · Overdue" : ""}
            </span>
            <span className={cn("font-semibold", p.text)}>{p.label}</span>
            {s?.status === "RETURNED" ? <span className="font-semibold text-warning-600">Returned for revision</span> : null}
          </div>
          {grade ? (
            <p className="mt-2 text-xs text-muted">
              Score: <span className="font-semibold text-ink">{grade.marks}</span> / {a.maximumMarks}
            </p>
          ) : progress != null ? (
            <ProgressBar value={progress} size="xs" className="mt-2.5" barClassName={p.bar} />
          ) : null}
        </div>
      </div>
    </Link>
  );
}

export function StudentAssignmentsPage() {
  const { user } = useShell();
  const [params] = useSearchParams();
  const raw = params.get("tab");
  const tab: Tab = raw === "submitted" || raw === "graded" ? raw : "pending";
  const lists = useQueries({
    queries: TABS.map((t) => ({
      queryKey: ["assignments", { tab: t }],
      queryFn: () => api.assignments.list({ tab: t, pageSize: 100, order: t === "pending" ? "asc" : "desc" }),
    })),
  });
  const current = lists[TABS.indexOf(tab)]!;

  return (
    <>
      <PageHeader title="Assignments" subtitle="Track, submit and review your work" backHref="/student/dashboard" />
      <TabLinks
        full
        className="mb-5 md:inline-flex md:w-auto"
        tabs={[
          { label: "Pending", href: "/student/assignments", active: tab === "pending", count: lists[0]!.data?.meta.total },
          { label: "Submitted", href: "/student/assignments?tab=submitted", active: tab === "submitted", count: lists[1]!.data?.meta.total },
          { label: "Graded", href: "/student/assignments?tab=graded", active: tab === "graded", count: lists[2]!.data?.meta.total },
        ]}
      />
      <QueryState query={current}>
        {(page) =>
          page.data.length === 0 ? (
            <EmptyState icon={<ClipboardList />} title={tab === "pending" ? "You're all caught up!" : "Nothing here yet"} />
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {page.data.map((a) => (
                <AssignmentCard key={a.id} assignment={a} href={`/student/assignments/${a.id}`} timeZone={user.timeZone} tab={tab} />
              ))}
            </div>
          )
        }
      </QueryState>
    </>
  );
}

const statusBadge: Record<string, { label: string; tone: "green" | "blue" | "gray" | "orange" }> = {
  GRADED: { label: "Graded", tone: "green" },
  SUBMITTED: { label: "Submitted", tone: "blue" },
  RETURNED: { label: "Returned", tone: "orange" },
  DRAFT: { label: "Draft", tone: "gray" },
};

function SubmissionForm({ assignment, submission }: { assignment: Assignment; submission: Submission | null | undefined }) {
  const qc = useQueryClient();
  const [text, setText] = useState(submission?.answerText ?? "");
  const [files, setFiles] = useState<UploadedFile[]>(submission?.attachments ?? []);
  const [progress, setProgress] = useState(submission?.progressPercentage ?? 0);
  const save = useMutation({
    mutationFn: (submit: boolean) =>
      api.assignments.submit(assignment.id, { answerText: text.trim() || null, attachmentFileIds: files.map((f) => f.id), progressPercentage: submit ? 100 : progress, submit }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["assignments"] });
      void qc.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
  const message = save.isError
    ? { ok: false, message: errorMessage(save.error) }
    : save.isSuccess
      ? { ok: true, message: save.variables ? "Your work has been submitted." : "Draft saved." }
      : null;

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(true);
      }}
    >
      <FormMessage state={message} />
      {submission?.status === "RETURNED" && submission.returnNote ? (
        <p className="rounded-xl bg-warning-light px-4 py-3 text-sm text-warning-600">
          <strong>Revision requested:</strong> {submission.returnNote}
        </p>
      ) : null}
      <Field label="Your answer" htmlFor="answerText">
        <Textarea id="answerText" value={text} onChange={(e) => setText(e.target.value)} rows={6} placeholder="Write your answer, notes or a link to your work…" />
      </Field>
      <Field label="Attachments">
        <FileUpload purpose="SUBMISSION_ATTACHMENT" courseId={assignment.courseId} value={files} onChange={setFiles} multiple label="Upload your work" />
      </Field>
      <Field label={`Progress — ${progress}%`} htmlFor="progress" hint="Track how far along you are; it updates your dashboard.">
        <input
          id="progress"
          type="range"
          min={0}
          max={100}
          step={5}
          value={progress}
          onChange={(event) => setProgress(Number(event.target.value))}
          className="w-full accent-[#6C5CE7]"
        />
      </Field>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={save.isPending || (!text.trim() && files.length === 0)}>
          {save.isPending && save.variables ? <Spinner /> : null} Submit assignment
        </Button>
        <Button type="button" variant="outline" disabled={save.isPending} onClick={() => save.mutate(false)}>
          {save.isPending && !save.variables ? <Spinner /> : null} Save draft
        </Button>
      </div>
    </form>
  );
}

export function StudentAssignmentDetailPage() {
  const { assignmentId = "" } = useParams();
  const { user } = useShell();
  const tz = user.timeZone;
  const query = useQuery({ queryKey: ["assignments", assignmentId], queryFn: () => api.assignments.get(assignmentId) });

  return (
    <QueryState query={query}>
      {(a) => {
        const p = priorityStyle(a.priority);
        const s = a.submission;
        const g = s?.grade?.publishedAt ? s.grade : null;
        const editable = !s || s.status === "DRAFT" || s.status === "RETURNED";
        const badge = statusBadge[s?.status ?? ""] ?? { label: "Pending", tone: "gray" as const };
        return (
          <>
            <PageHeader title={a.title} subtitle={a.course.title} backHref="/student/assignments" />
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <div className="space-y-5 lg:col-span-2">
                <Card className="p-5 sm:p-6">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={a.priority === "HIGH" ? "red" : a.priority === "MEDIUM" ? "orange" : "green"}>{p.label}</Badge>
                    <Badge tone={badge.tone}>{badge.label}</Badge>
                    {s?.isLate ? <Badge tone="red">Late</Badge> : null}
                    {s && s.attemptNumber > 1 ? <Badge tone="purple">Attempt {s.attemptNumber}</Badge> : null}
                  </div>
                  <h2 className="mt-3 text-lg font-semibold text-ink">{a.title}</h2>
                  <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-soft">{a.description || "No description provided."}</p>
                  {a.instructions ? <p className="mt-3 whitespace-pre-line rounded-xl bg-background p-4 text-sm leading-relaxed text-ink-soft">{a.instructions}</p> : null}
                  <dl className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="rounded-xl bg-background p-3">
                      <dt className="flex items-center gap-1.5 text-xs text-muted">
                        <CalendarClock className="h-3.5 w-3.5" /> Due
                      </dt>
                      <dd className="mt-0.5 text-sm font-semibold text-ink">{formatDateTime(a.dueDate, tz)}</dd>
                    </div>
                    <div className="rounded-xl bg-background p-3">
                      <dt className="flex items-center gap-1.5 text-xs text-muted">
                        <Award className="h-3.5 w-3.5" /> Total marks
                      </dt>
                      <dd className="mt-0.5 text-sm font-semibold text-ink">{a.maximumMarks}</dd>
                    </div>
                    <div className="rounded-xl bg-background p-3">
                      <dt className="text-xs text-muted">Teacher</dt>
                      <dd className="mt-0.5 text-sm font-semibold text-ink">{a.teacherName || shortTeacherName(a.teacher.fullName)}</dd>
                    </div>
                  </dl>
                  {a.attachments?.length ? (
                    <div className="mt-4 flex flex-wrap gap-2">
                      {a.attachments.map((f) => (
                        <FileLink key={f.id} file={f} />
                      ))}
                    </div>
                  ) : null}
                </Card>

                <Card className="p-5 sm:p-6">
                  <CardHeader title={editable ? "Submit Your Work" : "Your Submission"} icon={<FileText />} />
                  <div className="mt-4">
                    {editable ? (
                      a.canSubmit === false ? (
                        <p className="text-sm text-muted">{a.status === "CLOSED" ? "This assignment is closed." : "The due date has passed and late submissions are not accepted."}</p>
                      ) : (
                        <SubmissionForm key={s?.id ?? "new"} assignment={a} submission={s} />
                      )
                    ) : (
                      <div className="space-y-4">
                        <p className="text-xs text-muted">Submitted {s?.submittedAt ? formatDateTime(s.submittedAt, tz) : ""}</p>
                        {s?.answerText ? <p className="whitespace-pre-line rounded-xl bg-background p-4 text-sm leading-relaxed text-ink-soft">{s.answerText}</p> : null}
                        {s?.attachments?.length ? (
                          <div className="flex flex-wrap gap-2">
                            {s.attachments.map((f) => (
                              <FileLink key={f.id} file={f} />
                            ))}
                          </div>
                        ) : null}
                      </div>
                    )}
                  </div>
                </Card>
              </div>

              <Card className="h-fit p-5">
                <CardHeader title="Grading Feedback" icon={<Award />} />
                {g ? (
                  <div className="mt-4">
                    <div className="flex items-end gap-3">
                      <span className="text-4xl font-bold text-ink">{g.gradeLetter}</span>
                      <span className="pb-1 text-sm text-muted">
                        {g.marks} / {a.maximumMarks} marks
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-muted">
                      {g.percentage}% · {g.gradePoints} grade points · published {formatDate(g.publishedAt!, tz)}
                    </p>
                    <p className="mt-4 whitespace-pre-line rounded-xl bg-primary-50 p-4 text-sm leading-relaxed text-ink-soft">{g.feedback || "No written feedback."}</p>
                  </div>
                ) : (
                  <p className="mt-3 flex items-start gap-2 text-sm text-muted">
                    {s?.status === "RETURNED" ? <RotateCcw className="mt-0.5 h-4 w-4 shrink-0 text-warning-600" /> : null}
                    {s?.status === "SUBMITTED" || s?.status === "GRADED"
                      ? "Your teacher will publish your grade after reviewing your work."
                      : s?.status === "RETURNED"
                        ? "Your teacher returned this work for revision. Update it and submit again."
                        : "Feedback appears here after grading."}
                  </p>
                )}
              </Card>
            </div>
          </>
        );
      }}
    </QueryState>
  );
}
