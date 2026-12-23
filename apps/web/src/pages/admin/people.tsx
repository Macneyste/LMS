import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, CalendarDays, KeyRound, Mail, MailPlus, MessageSquareText, Power, Trash2, UserPlus, Users } from "lucide-react";
import type { Course, ManagedUser } from "@learnova/shared-types";
import { CourseIcon } from "@/components/icons";
import { Fab } from "@/components/layout/fab";
import { PageHeader } from "@/components/layout/page-header";
import { useShell } from "@/components/layout/shell-context";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Input, Select, Textarea, Toggle } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import { IconBox } from "@/components/ui/icon-box";
import { QueryState } from "@/components/ui/query-state";
import { SubmitButton } from "@/components/ui/submit-button";
import { api, errorMessage, fieldErrors } from "@/lib/api";
import { formatDate, formatDateTime, formatTime, relativeTime } from "@/lib/dates";
import type { ActionState } from "@/lib/types";
import { cn, humanize } from "@/lib/utils";
import { StudentDetailPage } from "../staff/students";

type PersonRole = "STUDENT" | "TEACHER";

interface Person extends ManagedUser {
  identifier: string | null;
  studentProfile: { studentNumber: string | null; academicLevel: string | null; program: string | null; enrollmentDate: string | null } | null;
  teacherProfile: { teacherNumber: string | null; title: string | null; department: string | null; specialization: string | null; qualification: string | null; biography: string | null } | null;
}

const STATUS_CHIPS = ["", "ACTIVE", "INVITED", "INACTIVE", "SUSPENDED"] as const;

const statusTone = (s: string) => (s === "ACTIVE" ? "green" : s === "INVITED" ? "orange" : s === "SUSPENDED" ? "red" : "gray") as "green" | "orange" | "red" | "gray";

function PeopleFilters({ base }: { base: string }) {
  const [params, setParams] = useSearchParams();
  const status = params.get("status") ?? "";
  const href = (s: string) => {
    const p = new URLSearchParams(params);
    if (s) p.set("status", s);
    else p.delete("status");
    const q = p.toString();
    return q ? `${base}?${q}` : base;
  };
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
      <div className="scrollbar-none -mx-1 flex flex-1 gap-2 overflow-x-auto px-1">
        {STATUS_CHIPS.map((s) => (
          <Link
            key={s || "all"}
            to={href(s)}
            preventScrollReset
            className={cn(
              "shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold",
              status === s ? "bg-primary text-white" : "border border-line bg-card text-ink-soft hover:border-primary/40",
            )}
          >
            {s ? humanize(s) : "All"}
          </Link>
        ))}
      </div>
      <form
        className="sm:w-64"
        onSubmit={(e) => {
          e.preventDefault();
          const q = String(new FormData(e.currentTarget).get("q") ?? "").trim();
          const next = new URLSearchParams(params);
          if (q) next.set("q", q);
          else next.delete("q");
          setParams(next);
        }}
      >
        <Input name="q" defaultValue={params.get("q") ?? ""} placeholder="Search by name, email or ID…" aria-label="Search" className="h-10" />
      </form>
    </div>
  );
}

function usePeople(role: PersonRole) {
  const [params] = useSearchParams();
  const status = params.get("status") || undefined;
  const search = params.get("q") || undefined;
  return useQuery({
    queryKey: [role === "STUDENT" ? "students" : "teachers", "admin", status, search],
    queryFn: () => (role === "STUDENT" ? api.students.list({ status, search, pageSize: 100 }) : api.teachers.list({ status, search, pageSize: 100 })),
    select: (p) => ({ rows: p.data as unknown as Person[], total: p.meta.total }),
  });
}

export function AdminStudentsPage() {
  const people = usePeople("STUDENT");
  return (
    <>
      <PageHeader
        title="Students"
        subtitle="Manage student accounts and enrollments"
        backHref="/admin/dashboard"
        action={
          <ButtonLink to="/admin/students/new" size="sm">
            <UserPlus className="h-4 w-4" /> Add student
          </ButtonLink>
        }
      />
      <PeopleFilters base="/admin/students" />
      <QueryState query={people}>
        {({ rows, total }) =>
          rows.length === 0 ? (
            <EmptyState icon={<Users />} title="No students found" />
          ) : (
            <>
              <div className="overflow-hidden rounded-card border border-line/70 bg-card shadow-card">
                <div className="hidden grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)_minmax(0,1.6fr)_100px_120px] gap-4 border-b border-line bg-background/60 px-5 py-3 text-[11px] font-semibold uppercase tracking-wide text-muted lg:grid">
                  <span>Student</span>
                  <span>Student ID</span>
                  <span>Programme</span>
                  <span>Status</span>
                  <span className="text-right">Last sign-in</span>
                </div>
                <ul className="divide-y divide-line/70">
                  {rows.map((s) => (
                    <li key={s.id}>
                      <Link
                        to={`/admin/students/${s.id}`}
                        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3.5 hover:bg-primary-50/50 sm:px-5 lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)_minmax(0,1.6fr)_100px_120px]"
                      >
                        <span className="flex min-w-0 items-center gap-3">
                          <Avatar name={s.fullName} src={s.avatarUrl} size={38} />
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-semibold text-ink">{s.fullName}</span>
                            <span className="block truncate text-xs text-muted">{s.email}</span>
                          </span>
                        </span>
                        <span className="text-right text-xs font-medium text-ink-soft lg:text-left">{s.identifier ?? "—"}</span>
                        <span className="hidden truncate text-xs text-ink-soft lg:block">
                          {[s.studentProfile?.program, s.studentProfile?.academicLevel].filter(Boolean).join(" · ") || "—"}
                        </span>
                        <span className="hidden lg:block">
                          <Badge tone={statusTone(s.status)}>{humanize(s.status)}</Badge>
                        </span>
                        <span className="hidden text-right text-xs text-muted lg:block">{s.lastLoginAt ? relativeTime(s.lastLoginAt) : "Never"}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
              {total > rows.length ? <p className="mt-3 text-xs text-muted">Showing the first {rows.length} of {total}. Refine the search to narrow the list.</p> : null}
            </>
          )
        }
      </QueryState>
      <Fab href="/admin/students/new" label="Add student" />
    </>
  );
}

export function AdminTeachersPage() {
  const people = usePeople("TEACHER");
  const courses = useQuery({ queryKey: ["courses", "options"], queryFn: () => api.courses.list({ pageSize: 100 }), select: (p) => p.data });
  const byTeacher = new Map<string, Course[]>();
  for (const c of courses.data ?? []) for (const t of c.teachers) byTeacher.set(t.id, [...(byTeacher.get(t.id) ?? []), c]);

  return (
    <>
      <PageHeader
        title="Teachers"
        subtitle="Manage teacher accounts and course assignments"
        backHref="/admin/dashboard"
        action={
          <ButtonLink to="/admin/teachers/new" size="sm">
            <UserPlus className="h-4 w-4" /> Add teacher
          </ButtonLink>
        }
      />
      <PeopleFilters base="/admin/teachers" />
      <QueryState query={people}>
        {({ rows }) =>
          rows.length === 0 ? (
            <EmptyState icon={<Users />} title="No teachers found" />
          ) : (
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {rows.map((t) => {
                const taught = byTeacher.get(t.id) ?? [];
                const enrolled = taught.reduce((n, c) => n + c.studentCount, 0);
                return (
                  <li key={t.id}>
                    <Link to={`/admin/teachers/${t.id}`} className="flex h-full flex-col rounded-card border border-line/70 bg-card p-5 shadow-card transition-shadow hover:shadow-pop">
                      <div className="flex items-center gap-3">
                        <Avatar name={t.fullName} src={t.avatarUrl} size={48} />
                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-2 truncate text-[15px] font-semibold text-ink">
                            {t.teacherProfile?.title ? `${t.teacherProfile.title} ` : ""}
                            {t.fullName}
                            {t.status !== "ACTIVE" ? <Badge tone={statusTone(t.status)}>{humanize(t.status)}</Badge> : null}
                          </p>
                          <p className="truncate text-xs text-muted">{t.teacherProfile?.department ?? t.email}</p>
                        </div>
                      </div>
                      <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                        <span className="flex items-center gap-1.5 rounded-lg bg-background px-2.5 py-2 text-ink-soft">
                          <BookOpen className="h-3.5 w-3.5 text-primary" /> {taught.length} courses
                        </span>
                        <span className="flex items-center gap-1.5 rounded-lg bg-background px-2.5 py-2 text-ink-soft">
                          <Users className="h-3.5 w-3.5 text-primary" /> {enrolled} enrollments
                        </span>
                      </div>
                      <p className="mt-3 truncate text-xs text-muted">{taught.map((c) => c.code).join(", ") || "No courses assigned"}</p>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )
        }
      </QueryState>
      <Fab href="/admin/teachers/new" label="Add teacher" />
    </>
  );
}

function PersonForm({ role }: { role: PersonRole }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const courses = useQuery({ queryKey: ["courses", "options"], queryFn: () => api.courses.list({ pageSize: 100 }), select: (p) => p.data });
  const base = role === "STUDENT" ? "/admin/students" : "/admin/teachers";
  const create = useMutation({
    mutationFn: (body: Record<string, unknown>) => (role === "STUDENT" ? api.students.create(body) : api.teachers.create(body)),
    onSuccess: (created) => {
      qc.invalidateQueries({ queryKey: [role === "STUDENT" ? "students" : "teachers"] });
      qc.invalidateQueries({ queryKey: ["courses"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      navigate(`${base}/${created.id}?created=1`);
    },
  });
  const errors = fieldErrors(create.error);
  const text = (d: FormData, k: string) => String(d.get(k) ?? "").trim() || undefined;

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        const d = new FormData(e.currentTarget);
        const body: Record<string, unknown> = {
          firstName: text(d, "firstName"),
          lastName: text(d, "lastName"),
          email: text(d, "email"),
          phone: text(d, "phone") ?? null,
          courseIds: d.getAll("courseIds").map(String),
          sendInvitation: d.get("sendInvitation") === "on",
        };
        if (role === "STUDENT") Object.assign(body, { studentNumber: text(d, "number"), program: text(d, "program") ?? null, academicLevel: text(d, "academicLevel") ?? null, enrollmentDate: text(d, "enrollmentDate") });
        else Object.assign(body, { teacherNumber: text(d, "number"), title: text(d, "title") ?? null, department: text(d, "department") ?? null, specialization: text(d, "specialization") ?? null, qualification: text(d, "qualification") ?? null });
        create.mutate(body);
      }}
    >
      <FormMessage state={create.isError ? { ok: false, message: Object.keys(errors).length ? "Please correct the highlighted fields." : errorMessage(create.error) } : null} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="First name" htmlFor="firstName" errors={errors.firstName}>
          <Input id="firstName" name="firstName" required maxLength={80} autoComplete="off" />
        </Field>
        <Field label="Last name" htmlFor="lastName" errors={errors.lastName}>
          <Input id="lastName" name="lastName" required maxLength={80} autoComplete="off" />
        </Field>
        <Field label="Email" htmlFor="email" errors={errors.email}>
          <Input id="email" name="email" type="email" required autoComplete="off" />
        </Field>
        <Field label="Phone (optional)" htmlFor="phone" errors={errors.phone}>
          <Input id="phone" name="phone" type="tel" autoComplete="off" />
        </Field>
        <Field label={role === "STUDENT" ? "Student ID" : "Staff ID"} htmlFor="number" hint="Leave blank to generate one." errors={errors.studentNumber ?? errors.teacherNumber}>
          <Input id="number" name="number" maxLength={32} placeholder={role === "STUDENT" ? "STU-2026-0013" : "TCH-0005"} />
        </Field>
        {role === "STUDENT" ? (
          <>
            <Field label="Programme" htmlFor="program" errors={errors.program}>
              <Input id="program" name="program" maxLength={120} placeholder="B.Tech Computer Science" />
            </Field>
            <Field label="Academic level" htmlFor="academicLevel" errors={errors.academicLevel}>
              <Input id="academicLevel" name="academicLevel" maxLength={80} placeholder="Year 1" />
            </Field>
            <Field label="Enrollment date" htmlFor="enrollmentDate" errors={errors.enrollmentDate}>
              <Input id="enrollmentDate" name="enrollmentDate" type="date" />
            </Field>
          </>
        ) : (
          <>
            <Field label="Title" htmlFor="title" errors={errors.title}>
              <Input id="title" name="title" maxLength={24} placeholder="Dr." />
            </Field>
            <Field label="Department" htmlFor="department" errors={errors.department}>
              <Input id="department" name="department" maxLength={120} />
            </Field>
            <Field label="Specialization" htmlFor="specialization" errors={errors.specialization}>
              <Input id="specialization" name="specialization" maxLength={160} />
            </Field>
            <Field label="Qualification" htmlFor="qualification" errors={errors.qualification}>
              <Input id="qualification" name="qualification" maxLength={160} />
            </Field>
          </>
        )}
      </div>
      {courses.data?.length ? (
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink">{role === "STUDENT" ? "Enroll in courses" : "Assign to courses"}</legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {courses.data
              .filter((c) => c.status !== "ARCHIVED")
              .map((c) => (
                <label
                  key={c.id}
                  className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-line px-3 py-2.5 text-sm hover:bg-primary-50/60 has-[:checked]:border-primary has-[:checked]:bg-primary-50"
                >
                  <input type="checkbox" name="courseIds" value={c.id} className="h-4 w-4 accent-[#6C5CE7]" />
                  <span className="min-w-0 truncate text-ink">{c.title}</span>
                  <span className="ml-auto text-xs text-muted">{c.code}</span>
                </label>
              ))}
          </div>
          {errors.courseIds ? <p className="mt-1 text-xs text-danger">{errors.courseIds}</p> : null}
        </fieldset>
      ) : null}
      <div className="rounded-xl border border-line/70 px-4">
        <Toggle
          name="sendInvitation"
          defaultChecked
          label="Email an activation invitation"
          description="The person sets their own password from the invitation link. Nobody else ever sees it."
        />
      </div>
      <div className="flex flex-wrap gap-3">
        <SubmitButton pending={create.isPending} pendingLabel="Creating…">
          Create {role === "STUDENT" ? "student" : "teacher"}
        </SubmitButton>
        <ButtonLink to={base} variant="outline">
          Cancel
        </ButtonLink>
      </div>
    </form>
  );
}

export function AdminStudentNewPage() {
  return (
    <>
      <PageHeader title="Add Student" backHref="/admin/students" />
      <Card className="max-w-3xl p-5 sm:p-6">
        <PersonForm role="STUDENT" />
      </Card>
    </>
  );
}

export function AdminTeacherNewPage() {
  return (
    <>
      <PageHeader title="Add Teacher" backHref="/admin/teachers" />
      <Card className="max-w-3xl p-5 sm:p-6">
        <PersonForm role="TEACHER" />
      </Card>
    </>
  );
}

/** Account details, access and lifecycle actions for one person (admin only). */
function AccountPanel({ userId, role }: { userId: string; role: PersonRole }) {
  const { user: me } = useShell();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const person = useQuery({ queryKey: [role === "STUDENT" ? "students" : "teachers", userId, "account"], queryFn: () => api.users.get(userId), select: (d) => d as unknown as Person });
  const [result, setResult] = useState<ActionState | null>(params.get("created") ? { ok: true, message: "Account created." } : null);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["students"] });
    qc.invalidateQueries({ queryKey: ["teachers"] });
  };
  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) => (role === "STUDENT" ? api.students.update(userId, body) : api.teachers.update(userId, body)),
    onSuccess: () => {
      refresh();
      setResult({ ok: true, message: "Details saved." });
    },
  });
  const act = useMutation({
    mutationFn: async (action: "activate" | "deactivate" | "suspend" | "invite" | "reset" | "delete") => {
      if (action === "activate") return api.users.setStatus(userId, "ACTIVE");
      if (action === "deactivate") return api.users.setStatus(userId, "INACTIVE");
      if (action === "suspend") return api.users.setStatus(userId, "SUSPENDED");
      if (action === "invite") return api.users.resendInvitation(userId);
      if (action === "reset") return api.users.resetAccess(userId);
      return api.users.remove(userId);
    },
    onSuccess: (_d, action) => {
      refresh();
      if (action === "delete") navigate(role === "STUDENT" ? "/admin/students" : "/admin/teachers", { replace: true });
      else
        setResult({
          ok: true,
          message:
            action === "invite" ? "Invitation sent." : action === "reset" ? "Signed out everywhere and a reset code was emailed." : "Status updated.",
        });
    },
    onError: (e) => setResult({ ok: false, message: errorMessage(e) }),
  });
  const errors = fieldErrors(save.error);
  const isSelf = me.id === userId;

  return (
    <Card className="space-y-6 p-5">
      <QueryState query={person}>
        {(p) => {
          const profile = p.studentProfile ?? p.teacherProfile;
          return (
            <>
              <FormMessage state={save.isError ? { ok: false, message: Object.keys(errors).length ? "Please correct the highlighted fields." : errorMessage(save.error) } : result} />
              <div>
                <p className="mb-3 text-sm font-semibold text-ink">Account details</p>
                <form
                  className="space-y-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const d = new FormData(e.currentTarget);
                    const body: Record<string, unknown> = {};
                    for (const [k, v] of d.entries()) body[k] = String(v).trim() || null;
                    save.mutate(body);
                  }}
                >
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                    <Field label="First name" htmlFor="acc-first" errors={errors.firstName}>
                      <Input id="acc-first" name="firstName" defaultValue={p.firstName} required maxLength={80} />
                    </Field>
                    <Field label="Last name" htmlFor="acc-last" errors={errors.lastName}>
                      <Input id="acc-last" name="lastName" defaultValue={p.lastName} required maxLength={80} />
                    </Field>
                  </div>
                  <Field label="Email" htmlFor="acc-email" errors={errors.email}>
                    <Input id="acc-email" name="email" type="email" defaultValue={p.email} required />
                  </Field>
                  <Field label="Phone" htmlFor="acc-phone" errors={errors.phone}>
                    <Input id="acc-phone" name="phone" type="tel" defaultValue={p.phone ?? ""} />
                  </Field>
                  {role === "STUDENT" ? (
                    <>
                      <Field label="Programme" htmlFor="acc-program" errors={errors.program}>
                        <Input id="acc-program" name="program" defaultValue={p.studentProfile?.program ?? ""} maxLength={120} />
                      </Field>
                      <Field label="Academic level" htmlFor="acc-level" errors={errors.academicLevel}>
                        <Input id="acc-level" name="academicLevel" defaultValue={p.studentProfile?.academicLevel ?? ""} maxLength={80} />
                      </Field>
                    </>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                        <Field label="Title" htmlFor="acc-title" errors={errors.title}>
                          <Input id="acc-title" name="title" defaultValue={p.teacherProfile?.title ?? ""} maxLength={24} />
                        </Field>
                        <Field label="Department" htmlFor="acc-dept" errors={errors.department}>
                          <Input id="acc-dept" name="department" defaultValue={p.teacherProfile?.department ?? ""} maxLength={120} />
                        </Field>
                      </div>
                      <Field label="Specialization" htmlFor="acc-spec" errors={errors.specialization}>
                        <Input id="acc-spec" name="specialization" defaultValue={p.teacherProfile?.specialization ?? ""} maxLength={160} />
                      </Field>
                      <Field label="Biography" htmlFor="acc-bio" errors={errors.biography}>
                        <Textarea id="acc-bio" name="biography" defaultValue={p.teacherProfile?.biography ?? ""} rows={3} maxLength={2000} />
                      </Field>
                    </>
                  )}
                  <SubmitButton size="sm" pending={save.isPending} pendingLabel="Saving…">
                    Save details
                  </SubmitButton>
                </form>
                {profile ? <p className="mt-2 text-[11px] text-muted">ID {p.identifier ?? "—"}</p> : null}
              </div>

              {!isSelf ? (
                <div className="space-y-3 border-t border-line pt-5">
                  <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                    <KeyRound className="h-4 w-4 text-muted" /> Access
                  </p>
                  <p className="text-xs text-muted">
                    Status: <Badge tone={statusTone(p.status)}>{humanize(p.status)}</Badge>
                    {p.lastLoginAt ? ` · last signed in ${relativeTime(p.lastLoginAt)}` : " · never signed in"}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {p.status === "INVITED" ? (
                      <Button size="sm" variant="secondary" disabled={act.isPending} onClick={() => act.mutate("invite")}>
                        <MailPlus className="h-4 w-4" /> Resend invitation
                      </Button>
                    ) : null}
                    {p.status === "ACTIVE" ? (
                      <>
                        <Button size="sm" variant="outline" disabled={act.isPending} onClick={() => window.confirm("Deactivate this account? The person is signed out and can no longer sign in.") && act.mutate("deactivate")}>
                          <Power className="h-4 w-4" /> Deactivate
                        </Button>
                        <Button size="sm" variant="ghost" disabled={act.isPending} onClick={() => window.confirm("Suspend this account?") && act.mutate("suspend")}>
                          Suspend
                        </Button>
                      </>
                    ) : p.status !== "INVITED" ? (
                      <Button size="sm" disabled={act.isPending} onClick={() => act.mutate("activate")}>
                        <Power className="h-4 w-4" /> Reactivate
                      </Button>
                    ) : null}
                    <Button size="sm" variant="ghost" disabled={act.isPending} onClick={() => window.confirm("Sign this person out everywhere and email them a password reset code?") && act.mutate("reset")}>
                      Reset access
                    </Button>
                  </div>
                  <div className="flex flex-wrap gap-2 border-t border-line pt-3">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-danger hover:bg-danger-light hover:text-danger"
                      disabled={act.isPending}
                      onClick={() => window.confirm("Delete this account? The person loses access; academic records are kept.") && act.mutate("delete")}
                    >
                      <Trash2 className="h-4 w-4" /> Delete
                    </Button>
                  </div>
                </div>
              ) : null}
            </>
          );
        }}
      </QueryState>
    </Card>
  );
}

function EnrollPanel({ studentId }: { studentId: string }) {
  const qc = useQueryClient();
  const courses = useQuery({ queryKey: ["courses", "options"], queryFn: () => api.courses.list({ pageSize: 100 }), select: (p) => p.data });
  const enrolled = useQuery({ queryKey: ["students", studentId, "courses"], queryFn: () => api.students.courses(studentId), select: (d) => d as unknown as { enrollmentId: string; status: string; course: { id: string; title: string; code: string } }[] });
  const [courseId, setCourseId] = useState("");
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["students", studentId] });
    qc.invalidateQueries({ queryKey: ["enrollments"] });
    qc.invalidateQueries({ queryKey: ["courses"] });
  };
  const enroll = useMutation({ mutationFn: () => api.enrollments.create({ studentId, courseId }), onSuccess: () => (setCourseId(""), refresh()) });
  const drop = useMutation({ mutationFn: (id: string) => api.enrollments.drop(id), onSuccess: refresh });
  const active = (enrolled.data ?? []).filter((e) => e.status !== "DROPPED");
  const taken = new Set(active.map((e) => e.course.id));
  const options = (courses.data ?? []).filter((c) => c.status === "PUBLISHED" && !taken.has(c.id));

  return (
    <Card className="p-5">
      <CardHeader title="Enrollments" />
      {enroll.isError || drop.isError ? <p className="mt-2 text-xs text-danger">{errorMessage(enroll.error ?? drop.error)}</p> : null}
      <ul className="mt-3 divide-y divide-line/70">
        {active.map((e) => (
          <li key={e.enrollmentId} className="flex items-center justify-between gap-2 py-2 text-[13px]">
            <span className="min-w-0 truncate text-ink">
              {e.course.title} <span className="text-muted">· {humanize(e.status)}</span>
            </span>
            {e.status === "ACTIVE" ? (
              <button type="button" className="text-xs font-semibold text-danger hover:underline" disabled={drop.isPending} onClick={() => window.confirm(`Drop ${e.course.code}? Progress and grades are kept.`) && drop.mutate(e.enrollmentId)}>
                Drop
              </button>
            ) : null}
          </li>
        ))}
        {!active.length ? <li className="py-2 text-sm text-muted">Not enrolled in any course.</li> : null}
      </ul>
      <div className="mt-3 flex gap-2">
        <Select value={courseId} onChange={(e) => setCourseId(e.target.value)} aria-label="Course to enroll in" className="flex-1">
          <option value="">Choose a course…</option>
          {options.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code} · {c.title}
            </option>
          ))}
        </Select>
        <Button variant="secondary" disabled={!courseId || enroll.isPending} onClick={() => enroll.mutate()}>
          Enroll
        </Button>
      </div>
    </Card>
  );
}

export function AdminStudentDetailPage() {
  const { studentId = "" } = useParams();
  return (
    <StudentDetailPage
      aside={() => (
        <>
          <AccountPanel userId={studentId} role="STUDENT" />
          <EnrollPanel studentId={studentId} />
        </>
      )}
    />
  );
}

function TeachingPanel({ teacherId }: { teacherId: string }) {
  const qc = useQueryClient();
  const courses = useQuery({ queryKey: ["courses", "options"], queryFn: () => api.courses.list({ pageSize: 100 }), select: (p) => p.data });
  const [courseId, setCourseId] = useState("");
  const list = courses.data ?? [];
  const mine = list.filter((c) => c.teachers.some((t) => t.id === teacherId));
  const update = useMutation({
    mutationFn: ({ course, add }: { course: Course; add: boolean }) => {
      const ids = course.teachers.map((t) => t.id).filter((id) => id !== teacherId);
      const next = add ? [...ids, teacherId] : ids;
      const primary = course.teachers.find((t) => t.isPrimary && next.includes(t.id))?.id ?? next[0];
      return api.courses.setTeachers(course.id, next, primary);
    },
    onSuccess: () => {
      setCourseId("");
      qc.invalidateQueries({ queryKey: ["courses"] });
      qc.invalidateQueries({ queryKey: ["teachers"] });
    },
  });
  return (
    <Card className="p-5">
      <CardHeader title="Teaching assignments" />
      {update.isError ? <p className="mt-2 text-xs text-danger">{errorMessage(update.error)}</p> : null}
      <ul className="mt-3 divide-y divide-line/70">
        {mine.map((c) => (
          <li key={c.id} className="flex items-center justify-between gap-2 py-2 text-[13px]">
            <span className="min-w-0 truncate text-ink">
              {c.code} · {c.title}
              {c.teachers.find((t) => t.id === teacherId)?.isPrimary ? <span className="text-muted"> · primary</span> : null}
            </span>
            <button type="button" className="text-xs font-semibold text-danger hover:underline" disabled={update.isPending} onClick={() => window.confirm(`Remove from ${c.code}?`) && update.mutate({ course: c, add: false })}>
              Remove
            </button>
          </li>
        ))}
        {!mine.length ? <li className="py-2 text-sm text-muted">No courses assigned.</li> : null}
      </ul>
      <div className="mt-3 flex gap-2">
        <Select value={courseId} onChange={(e) => setCourseId(e.target.value)} aria-label="Course to assign" className="flex-1">
          <option value="">Assign a course…</option>
          {list
            .filter((c) => c.status !== "ARCHIVED" && !mine.some((m) => m.id === c.id))
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} · {c.title}
              </option>
            ))}
        </Select>
        <Button variant="secondary" disabled={!courseId || update.isPending} onClick={() => update.mutate({ course: list.find((c) => c.id === courseId)!, add: true })}>
          Assign
        </Button>
      </div>
    </Card>
  );
}

export function AdminTeacherDetailPage() {
  const { teacherId = "" } = useParams();
  const { user } = useShell();
  const tz = user.timeZone;
  const teacher = useQuery({ queryKey: ["teachers", teacherId], queryFn: () => api.teachers.get(teacherId), select: (d) => d as unknown as Person & { summary: { courses: number; students: number } } });
  const courses = useQuery({ queryKey: ["teachers", teacherId, "courses"], queryFn: () => api.teachers.courses(teacherId), select: (d) => d as unknown as (Course & { isPrimary: boolean })[] });
  const schedule = useQuery({ queryKey: ["teachers", teacherId, "schedule"], queryFn: () => api.teachers.schedule(teacherId) });

  return (
    <QueryState query={teacher}>
      {(t) => (
        <>
          <PageHeader title={`${t.teacherProfile?.title ? `${t.teacherProfile.title} ` : ""}${t.fullName}`} subtitle="Teacher profile" backHref="/admin/teachers" />
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <div className="space-y-5">
              <Card className="p-6 text-center">
                <Avatar name={t.fullName} src={t.avatarUrl} size={88} ring className="mx-auto" />
                <h2 className="mt-3 text-lg font-bold text-ink">{t.fullName}</h2>
                <p className="mt-1 flex items-center justify-center gap-1.5 text-xs text-muted">
                  <Mail className="h-3.5 w-3.5" /> {t.email}
                </p>
                <p className="mt-1 text-xs text-ink-soft">{[t.identifier, t.teacherProfile?.department, t.teacherProfile?.specialization].filter(Boolean).join(" · ")}</p>
                <div className="mt-2 flex flex-wrap justify-center gap-2">
                  <Badge tone={statusTone(t.status)}>{humanize(t.status)}</Badge>
                  <Badge tone="gray">Joined {formatDate(t.createdAt, tz)}</Badge>
                </div>
                <div className="mt-5 grid grid-cols-2 divide-x divide-line rounded-2xl bg-background py-3">
                  <div>
                    <p className="text-lg font-bold text-ink">{t.summary.courses}</p>
                    <p className="text-[11px] text-muted">Courses</p>
                  </div>
                  <div>
                    <p className="text-lg font-bold text-ink">{t.summary.students}</p>
                    <p className="text-[11px] text-muted">Students</p>
                  </div>
                </div>
                <ButtonLink to={`/admin/messages?to=${t.id}`} variant="secondary" className="mt-5 w-full">
                  <MessageSquareText className="h-4 w-4" /> Send message
                </ButtonLink>
              </Card>
              <AccountPanel userId={teacherId} role="TEACHER" />
              <TeachingPanel teacherId={teacherId} />
            </div>
            <div className="space-y-5 lg:col-span-2">
              <Card className="p-5">
                <CardHeader title="Courses" />
                <QueryState query={courses}>
                  {(rows) =>
                    rows.length ? (
                      <ul className="mt-4 space-y-3">
                        {rows.map((c) => (
                          <li key={c.id}>
                            <Link to={`/admin/courses/${c.id}`} className="flex items-center gap-3.5 rounded-xl p-2 hover:bg-primary-50/60">
                              <IconBox tone={c.color}>
                                <CourseIcon icon={c.icon} />
                              </IconBox>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-semibold text-ink">{c.title}</p>
                                <p className="text-xs text-muted">
                                  {c.code} · {c.studentCount} students{c.isPrimary ? " · primary teacher" : ""}
                                </p>
                              </div>
                              {c.status !== "PUBLISHED" ? <Badge tone={c.status === "DRAFT" ? "orange" : "gray"}>{humanize(c.status)}</Badge> : null}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-3 text-sm text-muted">No courses assigned.</p>
                    )
                  }
                </QueryState>
              </Card>
              <Card className="p-5">
                <CardHeader title="Upcoming Classes" icon={<CalendarDays />} />
                <QueryState query={schedule}>
                  {(rows) =>
                    rows.length ? (
                      <ul className="mt-3 divide-y divide-line/70">
                        {rows.slice(0, 10).map((c) => (
                          <li key={c.id}>
                            <Link to={`/admin/live-classes/${c.id}`} className="flex items-center justify-between gap-3 py-2.5 text-[13px] hover:opacity-80">
                              <span className="min-w-0 truncate font-medium text-ink">
                                {c.title} <span className="text-muted">· {c.course.code}</span>
                              </span>
                              <span className="shrink-0 text-xs text-muted">
                                {formatDateTime(c.startTime, tz)} – {formatTime(c.endTime, tz)}
                              </span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-3 text-sm text-muted">No upcoming classes.</p>
                    )
                  }
                </QueryState>
              </Card>
            </div>
          </div>
        </>
      )}
    </QueryState>
  );
}
