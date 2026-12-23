import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Award, CalendarClock, FileText, Paperclip } from "lucide-react";
import { SubmissionForm } from "@/components/assignments/submission-form";
import { WithdrawButton } from "@/components/assignments/withdraw-button";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { requireRole } from "@/lib/auth";
import { formatDate, formatDateTime } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import type { Assignment, Grade, Submission } from "@/lib/types";
import { fileHref, priorityStyles, shortTeacherName } from "@/lib/utils";

export const metadata: Metadata = { title: "Assignment Details" };

export default async function AssignmentDetails({ params }: { params: Promise<{ assignmentId: string }> }) {
  const { assignmentId } = await params;
  const user = await requireRole("student");
  const supabase = await createClient();
  const tz = user.timeZone;

  const { data: assignment } = await supabase
    .from("assignments")
    .select("*, course:courses(id, title), teacher:profiles!assignments_teacher_id_fkey(full_name)")
    .eq("id", assignmentId)
    .maybeSingle();
  if (!assignment) notFound();
  const a = assignment as Assignment & { course: { id: string; title: string } | null; teacher: { full_name: string } | null };

  const { data: submission } = await supabase
    .from("submissions")
    .select("*")
    .eq("assignment_id", assignmentId)
    .eq("student_id", user.id)
    .maybeSingle();
  const s = submission as Submission | null;
  const { data: grade } = s ? await supabase.from("grades").select("*").eq("submission_id", s.id).maybeSingle() : { data: null };
  const g = grade as Grade | null;
  const p = priorityStyles[a.priority];
  const late = s?.submitted_at ? new Date(s.submitted_at) > new Date(a.due_date) : false;

  return (
    <>
      <PageHeader title={a.title} subtitle={a.course?.title} backHref="/student/assignments" />
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card className="p-5 sm:p-6">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={a.priority === "high" ? "red" : a.priority === "medium" ? "orange" : "green"}>{p.label}</Badge>
              <Badge tone={s?.status === "graded" ? "green" : s?.status === "submitted" ? "blue" : "gray"}>
                {s?.status === "graded" ? "Graded" : s?.status === "submitted" ? "Submitted" : "Pending"}
              </Badge>
              {late ? <Badge tone="red">Late</Badge> : null}
            </div>
            <h2 className="mt-3 text-lg font-semibold text-ink">{a.title}</h2>
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-soft">{a.description || "No description provided."}</p>
            <dl className="mt-5 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-background p-3">
                <dt className="flex items-center gap-1.5 text-xs text-muted">
                  <CalendarClock className="h-3.5 w-3.5" /> Due
                </dt>
                <dd className="mt-0.5 text-sm font-semibold text-ink">{formatDateTime(a.due_date, tz)}</dd>
              </div>
              <div className="rounded-xl bg-background p-3">
                <dt className="flex items-center gap-1.5 text-xs text-muted">
                  <Award className="h-3.5 w-3.5" /> Total marks
                </dt>
                <dd className="mt-0.5 text-sm font-semibold text-ink">{Number(a.total_marks)}</dd>
              </div>
              <div className="rounded-xl bg-background p-3">
                <dt className="text-xs text-muted">Teacher</dt>
                <dd className="mt-0.5 text-sm font-semibold text-ink">{shortTeacherName(a.teacher?.full_name) || "—"}</dd>
              </div>
            </dl>
            {a.attachment_url ? (
              <a
                href={fileHref(a.attachment_url)}
                target="_blank"
                rel="noreferrer"
                className="mt-4 inline-flex items-center gap-2 rounded-xl border border-line px-3.5 py-2.5 text-sm font-medium text-primary hover:bg-primary-50"
              >
                <Paperclip className="h-4 w-4" /> Assignment brief
              </a>
            ) : null}
          </Card>

          <Card className="p-5 sm:p-6">
            <CardHeader title={s && s.status !== "in_progress" ? "Your Submission" : "Submit Your Work"} icon={<FileText />} />
            <div className="mt-4">
              {!s || s.status === "in_progress" ? (
                <SubmissionForm
                  assignmentId={a.id}
                  studentId={user.id}
                  defaults={{ text: s?.submission_text ?? "", fileRef: s?.file_url ?? null, progress: s?.progress_percentage ?? 0 }}
                />
              ) : (
                <div className="space-y-4">
                  <p className="text-xs text-muted">Submitted {s.submitted_at ? formatDateTime(s.submitted_at, tz) : ""}</p>
                  {s.submission_text ? (
                    <p className="whitespace-pre-line rounded-xl bg-background p-4 text-sm leading-relaxed text-ink-soft">{s.submission_text}</p>
                  ) : null}
                  {s.file_url ? (
                    <a
                      href={fileHref(s.file_url)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 rounded-xl border border-line px-3.5 py-2.5 text-sm font-medium text-primary hover:bg-primary-50"
                    >
                      <Paperclip className="h-4 w-4" /> {s.file_url.split("/").pop()}
                    </a>
                  ) : null}
                  {s.status === "submitted" ? <WithdrawButton assignmentId={a.id} /> : null}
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
                <span className="text-4xl font-bold text-ink">{g.grade}</span>
                <span className="pb-1 text-sm text-muted">
                  {Number(g.marks)} / {Number(a.total_marks)} marks
                </span>
              </div>
              <p className="mt-1 text-xs text-muted">Graded {formatDate(g.graded_at, tz)}</p>
              <p className="mt-4 whitespace-pre-line rounded-xl bg-primary-50 p-4 text-sm leading-relaxed text-ink-soft">
                {g.feedback || "No written feedback."}
              </p>
            </div>
          ) : (
            <p className="mt-3 text-sm text-muted">
              {s?.status === "submitted" ? "Your teacher will review your work soon." : "Feedback appears here after grading."}
            </p>
          )}
        </Card>
      </div>
    </>
  );
}
