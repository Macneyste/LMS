import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarClock, ClipboardList, Download, FilePlus2, Inbox, Pencil, Users } from "lucide-react";
import { CourseIcon } from "@/components/icons";
import { Fab } from "@/components/layout/fab";
import { PageHeader } from "@/components/layout/page-header";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { IconBox } from "@/components/ui/icon-box";
import { TabLinks } from "@/components/ui/tabs";
import { requireRole } from "@/lib/auth";
import { getManagedCourses, getPendingSubmissions } from "@/lib/data/staff";
import { dateKey, formatDateTime, formatInZone, relativeTime, shiftDateKey, todayKey } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import type { Priority, SubmissionStatus } from "@/lib/types";
import { cn, fileHref, percent, priorityStyles } from "@/lib/utils";
import { AssignmentForm } from "./assignment-form";
import { DeleteAssignmentButton } from "./delete-assignment-button";
import { GradeForm } from "./grade-form";

type StaffRole = "teacher" | "admin";
const tabs = [
  { value: "upcoming", label: "Upcoming" },
  { value: "past", label: "Past Due" },
  { value: "review", label: "To Review" },
] as const;
type Tab = (typeof tabs)[number]["value"];

type ListRow = {
  id: string;
  title: string;
  due_date: string;
  priority: Priority;
  total_marks: number;
  course_id: string;
  course: { title: string; code: string; color: string; icon: string } | null;
  submissions: { status: SubmissionStatus }[];
};

export async function StaffAssignmentsPage({ role, tab: rawTab, course }: { role: StaffRole; tab?: string; course?: string }) {
  const user = await requireRole(role);
  const tab: Tab = tabs.find((t) => t.value === rawTab)?.value ?? "upcoming";
  const supabase = await createClient();
  const courses = await getManagedCourses(supabase, role === "teacher" ? { teacherId: user.id } : {});
  const selected = courses.some((c) => c.id === course) ? course : undefined;
  const scope = selected ? [selected] : courses.map((c) => c.id);
  const students = new Map(courses.map((c) => [c.id, c.students]));
  const base = `/${role}/assignments`;
  const nowIso = new Date().toISOString();

  const [pending, { data }] = await Promise.all([
    getPendingSubmissions(supabase, scope, 100),
    tab === "review"
      ? Promise.resolve({ data: [] })
      : supabase
          .from("assignments")
          .select("id, title, due_date, priority, total_marks, course_id, course:courses(title, code, color, icon), submissions(status)")
          .in("course_id", scope.length ? scope : ["00000000-0000-0000-0000-000000000000"])
          .filter("due_date", tab === "upcoming" ? "gte" : "lt", nowIso)
          .order("due_date", { ascending: tab === "upcoming" })
          .limit(100),
  ]);
  const rows = (data ?? []) as unknown as ListRow[];
  const href = (extra: Record<string, string | undefined>) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries({ tab, course: selected, ...extra })) if (v) params.set(k, v);
    return `${base}?${params}`;
  };

  return (
    <>
      <PageHeader
        title="Assignments"
        subtitle="Create assignments, review submissions and give feedback"
        backHref={`/${role}/dashboard`}
        action={
          <ButtonLink href={`${base}/new${selected ? `?course=${selected}` : ""}`} size="sm">
            <FilePlus2 className="h-4 w-4" /> New assignment
          </ButtonLink>
        }
      />
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <TabLinks
          full
          className="lg:inline-flex lg:w-auto"
          tabs={tabs.map((t) => ({ label: t.label, href: href({ tab: t.value }), active: t.value === tab, count: t.value === "review" ? pending.length : undefined }))}
        />
        <div className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1">
          {[{ id: undefined, code: "All" }, ...courses.map((c) => ({ id: c.id, code: c.code }))].map((c) => (
            <Link
              key={c.id ?? "all"}
              href={href({ course: c.id ?? "" })}
              scroll={false}
              className={cn(
                "shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold",
                selected === c.id ? "bg-primary text-white" : "border border-line bg-card text-ink-soft hover:border-primary/40",
              )}
            >
              {c.code}
            </Link>
          ))}
        </div>
      </div>

      {tab === "review" ? (
        pending.length === 0 ? (
          <EmptyState icon={<Inbox />} title="Nothing to review" description="New submissions will appear here." />
        ) : (
          <Card className="divide-y divide-line/70 p-2">
            {pending.map((s) => (
              <Link key={s.id} href={`${base}/${s.assignment?.id}?submission=${s.id}`} className="flex items-center gap-3 rounded-xl p-3 hover:bg-primary-50/60">
                <Avatar name={s.student?.full_name ?? "Student"} src={s.student?.avatar_url} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{s.student?.full_name}</p>
                  <p className="truncate text-xs text-muted">
                    {s.assignment?.title} · {s.assignment?.course?.code}
                  </p>
                </div>
                {s.submitted_at ? (
                  <span className={cn("text-xs", s.assignment && s.submitted_at > s.assignment.due_date ? "font-medium text-danger" : "text-muted")}>
                    {s.assignment && s.submitted_at > s.assignment.due_date ? "Late · " : ""}
                    {relativeTime(s.submitted_at)}
                  </span>
                ) : null}
              </Link>
            ))}
          </Card>
        )
      ) : rows.length === 0 ? (
        <EmptyState icon={<ClipboardList />} title={tab === "upcoming" ? "No upcoming assignments" : "No past assignments"} />
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {rows.map((a) => {
            const enrolled = students.get(a.course_id) ?? 0;
            const handedIn = a.submissions.filter((s) => s.status !== "in_progress").length;
            const graded = a.submissions.filter((s) => s.status === "graded").length;
            const p = priorityStyles[a.priority];
            return (
              <li key={a.id}>
                <Link href={`${base}/${a.id}`} className="flex gap-3.5 rounded-2xl border border-line/70 bg-card p-4 shadow-card hover:border-primary/30">
                  <IconBox tone={a.course?.color ?? "purple"}>
                    <CourseIcon icon={a.course?.icon} />
                  </IconBox>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-ink">{a.title}</p>
                      <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold", p.bg, p.text)}>{p.label.replace(" Priority", "")}</span>
                    </div>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-muted">
                      <CalendarClock className="h-3 w-3" /> {a.course?.code} · Due {formatDateTime(a.due_date, user.timeZone)}
                    </p>
                    <div className="mt-2.5 flex gap-4 text-xs">
                      <span className="text-ink-soft">
                        <b className="text-ink">{handedIn}</b>/{enrolled} submitted
                      </span>
                      <span className="text-ink-soft">
                        <b className="text-ink">{graded}</b> graded
                      </span>
                      {handedIn - graded > 0 ? <span className="font-semibold text-warning-600">{handedIn - graded} to review</span> : null}
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <Fab href={`${base}/new`} label="New assignment" />
    </>
  );
}

export async function AssignmentEditorPage({ role, assignmentId, course }: { role: StaffRole; assignmentId?: string; course?: string }) {
  const user = await requireRole(role);
  const supabase = await createClient();
  const tz = user.timeZone;
  const courses = await getManagedCourses(supabase, role === "teacher" ? { teacherId: user.id } : {});
  const base = `/${role}/assignments`;
  let existing: { id: string; course_id: string; title: string; description: string; due_date: string; priority: Priority; total_marks: number; attachment_url: string | null } | null = null;
  if (assignmentId) {
    const { data } = await supabase.from("assignments").select("*").eq("id", assignmentId).maybeSingle();
    existing = data;
    if (!existing || !courses.some((c) => c.id === existing!.course_id)) notFound();
  }
  if (!courses.length) {
    return (
      <>
        <PageHeader title="New Assignment" backHref={base} />
        <Card className="p-6 text-sm text-muted">You need an assigned course before creating assignments.</Card>
      </>
    );
  }
  const cancelHref = existing ? `${base}/${existing.id}` : base;
  return (
    <>
      <PageHeader title={existing ? "Edit Assignment" : "New Assignment"} backHref={cancelHref} />
      <Card className="max-w-3xl p-5 sm:p-6">
        <AssignmentForm
          courses={courses.map((c) => ({ id: c.id, title: c.title }))}
          cancelHref={cancelHref}
          defaults={
            existing
              ? {
                  id: existing.id,
                  courseId: existing.course_id,
                  title: existing.title,
                  description: existing.description,
                  dueDate: dateKey(existing.due_date, tz),
                  dueTime: formatInZone(existing.due_date, "HH:mm", tz),
                  priority: existing.priority,
                  totalMarks: Number(existing.total_marks),
                  attachment: existing.attachment_url,
                }
              : {
                  courseId: courses.some((c) => c.id === course) ? course! : courses[0].id,
                  title: "",
                  description: "",
                  dueDate: shiftDateKey(todayKey(tz), 7),
                  dueTime: "23:59",
                  priority: "medium",
                  totalMarks: 100,
                  attachment: null,
                }
          }
        />
      </Card>
    </>
  );
}

type SubmissionRow = {
  id: string;
  student_id: string;
  submission_text: string;
  file_url: string | null;
  progress_percentage: number;
  submitted_at: string | null;
  status: SubmissionStatus;
  grade: { marks: number; grade: string | null; feedback: string; graded_at: string } | { marks: number; grade: string | null; feedback: string; graded_at: string }[] | null;
};

const statusBadge: Record<SubmissionStatus | "missing", { label: string; tone: "gray" | "orange" | "blue" | "green" | "red" }> = {
  missing: { label: "Not started", tone: "gray" },
  in_progress: { label: "In progress", tone: "orange" },
  submitted: { label: "Submitted", tone: "blue" },
  graded: { label: "Graded", tone: "green" },
};

export async function StaffAssignmentDetailPage({ role, assignmentId, submissionId }: { role: StaffRole; assignmentId: string; submissionId?: string }) {
  const user = await requireRole(role);
  if (!/^[0-9a-f-]{36}$/i.test(assignmentId)) notFound();
  const supabase = await createClient();
  const tz = user.timeZone;
  const { data: assignment } = await supabase
    .from("assignments")
    .select("*, course:courses(id, title, code, color, icon)")
    .eq("id", assignmentId)
    .maybeSingle();
  if (!assignment) notFound();
  const { data: canManage } = await supabase.rpc("can_manage_course", { p_course: assignment.course_id });
  if (!canManage) notFound();

  const [{ data: enrolled }, { data: subs }] = await Promise.all([
    supabase
      .from("enrollments")
      .select("student:profiles!enrollments_student_id_fkey(id, full_name, avatar_url)")
      .eq("course_id", assignment.course_id)
      .in("status", ["active", "completed"]),
    supabase.from("submissions").select("*, grade:grades(marks, grade, feedback, graded_at)").eq("assignment_id", assignmentId),
  ]);
  const students = ((enrolled ?? []) as unknown as { student: { id: string; full_name: string; avatar_url: string | null } | null }[])
    .map((e) => e.student)
    .filter((s): s is NonNullable<typeof s> => Boolean(s))
    .sort((a, b) => a.full_name.localeCompare(b.full_name));
  const submissions = (subs ?? []) as unknown as SubmissionRow[];
  const gradeOf = (s: SubmissionRow) => (Array.isArray(s.grade) ? s.grade[0] ?? null : s.grade);
  const byStudent = new Map(submissions.map((s) => [s.student_id, s]));
  const total = Number(assignment.total_marks);
  const handedIn = submissions.filter((s) => s.status !== "in_progress");
  const graded = submissions.filter((s) => gradeOf(s));
  const avg = graded.length ? Math.round(graded.reduce((sum, s) => sum + Number(gradeOf(s)!.marks), 0) / graded.length / total * 100) : null;
  const active = submissionId ? submissions.find((s) => s.id === submissionId) : undefined;
  const activeStudent = active ? students.find((s) => s.id === active.student_id) : undefined;
  const base = `/${role}/assignments/${assignmentId}`;
  const p = priorityStyles[assignment.priority as Priority];
  const course = assignment.course as { title: string; code: string; color: string; icon: string } | null;

  return (
    <>
      <PageHeader
        title={assignment.title}
        subtitle={course?.title}
        backHref={`/${role}/assignments`}
        action={
          <ButtonLink href={`${base}/edit`} variant="outline" size="sm">
            <Pencil className="h-4 w-4" /> Edit
          </ButtonLink>
        }
      />
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card className="p-5 sm:p-6">
            <div className="flex flex-wrap items-center gap-2">
              <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-semibold", p.bg, p.text)}>{p.label}</span>
              <Badge tone="gray">{total} marks</Badge>
              <span className="flex items-center gap-1 text-xs text-muted">
                <CalendarClock className="h-3.5 w-3.5" /> Due {formatDateTime(assignment.due_date, tz)}
              </span>
            </div>
            {assignment.description ? <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-ink-soft">{assignment.description}</p> : null}
            {assignment.attachment_url ? (
              <a href={fileHref(assignment.attachment_url)} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-2 rounded-xl border border-line px-3.5 py-2 text-[13px] font-semibold text-primary hover:bg-primary-50">
                <Download className="h-4 w-4" /> Attachment
              </a>
            ) : null}
            <div className="mt-5 grid grid-cols-3 gap-3">
              {[
                { label: "Submitted", value: `${handedIn.length}/${students.length}` },
                { label: "Graded", value: graded.length },
                { label: "Average", value: avg == null ? "—" : `${avg}%` },
              ].map((s) => (
                <div key={s.label} className="rounded-xl bg-background p-3 text-center">
                  <p className="text-lg font-bold text-ink">{s.value}</p>
                  <p className="text-[11px] font-medium text-muted">{s.label}</p>
                </div>
              ))}
            </div>
          </Card>

          {active && activeStudent ? (
            <Card id="grading" className="p-5 sm:p-6">
              <div className="flex items-center gap-3">
                <Avatar name={activeStudent.full_name} src={activeStudent.avatar_url} size={44} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-ink">{activeStudent.full_name}</p>
                  <p className="text-xs text-muted">
                    {active.submitted_at ? `Submitted ${formatDateTime(active.submitted_at, tz)}` : "Not submitted yet"}
                    {active.submitted_at && active.submitted_at > assignment.due_date ? <span className="font-semibold text-danger"> · Late</span> : null}
                  </p>
                </div>
                <Badge tone={statusBadge[active.status].tone}>{statusBadge[active.status].label}</Badge>
              </div>
              <div className="mt-4 rounded-xl bg-background p-4">
                {active.submission_text ? (
                  <p className="whitespace-pre-line text-sm leading-relaxed text-ink">{active.submission_text}</p>
                ) : (
                  <p className="text-sm text-muted">No written answer.</p>
                )}
                {active.file_url ? (
                  <a href={fileHref(active.file_url)} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-2 rounded-lg bg-card px-3 py-2 text-[13px] font-semibold text-primary shadow-card hover:bg-primary-50">
                    <Download className="h-4 w-4" /> {active.file_url.split("/").pop()?.replace(/^\d+-/, "")}
                  </a>
                ) : null}
              </div>
              {active.status === "in_progress" ? (
                <p className="mt-4 text-sm text-muted">This work is still a draft ({active.progress_percentage}% done). You can grade it once it is submitted.</p>
              ) : (
                <div className="mt-5">
                  <GradeForm submissionId={active.id} totalMarks={total} defaults={{ marks: gradeOf(active) ? Number(gradeOf(active)!.marks) : null, feedback: gradeOf(active)?.feedback ?? "" }} />
                </div>
              )}
            </Card>
          ) : null}
        </div>

        <div className="space-y-5">
          <Card className="p-2">
            <div className="px-3 pb-2 pt-3">
              <CardHeader title="Students" action={<span className="flex items-center gap-1 text-xs text-muted"><Users className="h-3.5 w-3.5" /> {students.length}</span>} />
            </div>
            {students.length === 0 ? (
              <p className="p-4 text-sm text-muted">No students enrolled.</p>
            ) : (
              <ul className="max-h-[560px] divide-y divide-line/70 overflow-y-auto">
                {students.map((st) => {
                  const sub = byStudent.get(st.id);
                  const g = sub ? gradeOf(sub) : null;
                  const status = sub?.status ?? "missing";
                  const content = (
                    <>
                      <Avatar name={st.full_name} src={st.avatar_url} size={34} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-semibold text-ink">{st.full_name}</p>
                        <Badge tone={statusBadge[status].tone} className="mt-0.5">{statusBadge[status].label}</Badge>
                      </div>
                      {g ? (
                        <span className="text-right text-xs">
                          <b className="block text-ink">{Number(g.marks)}/{total}</b>
                          <span className="text-primary">{g.grade}</span>
                        </span>
                      ) : sub && status === "in_progress" ? (
                        <span className="text-xs text-muted">{percent(sub.progress_percentage, 100)}%</span>
                      ) : null}
                    </>
                  );
                  return (
                    <li key={st.id}>
                      {sub ? (
                        <Link href={`${base}?submission=${sub.id}#grading`} scroll={false} className={cn("flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-primary-50/60", active?.id === sub.id && "bg-primary-50")}>
                          {content}
                        </Link>
                      ) : (
                        <div className="flex items-center gap-3 px-3 py-2.5 opacity-70">{content}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
          <Card className="p-5">
            <p className="mb-2 text-sm font-semibold text-ink">Danger zone</p>
            <p className="mb-3 text-xs text-muted">Deleting removes all submissions and grades for this assignment.</p>
            <DeleteAssignmentButton id={assignment.id} />
          </Card>
        </div>
      </div>
    </>
  );
}
