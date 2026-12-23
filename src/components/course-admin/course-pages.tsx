import type { ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookOpen, Clock3, Eye, Layers, PlayCircle, Users } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ProgressBar } from "@/components/ui/progress-bar";
import { TabLinks } from "@/components/ui/tabs";
import { CourseIcon } from "@/components/icons";
import { requireRole } from "@/lib/auth";
import { getCourseProgress } from "@/lib/data/common";
import { getCourseWithModules } from "@/lib/data/courses";
import { getCourseOverview } from "@/lib/data/staff";
import { relativeTime } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import type { Role } from "@/lib/types";
import { cn, toneOf } from "@/lib/utils";
import { AddModule, LessonControls, ModuleHeader } from "./content-controls";
import { LessonForm } from "./lesson-form";

type StaffRole = Exclude<Role, "student">;

async function loadManageable(role: StaffRole, courseId: string) {
  const user = await requireRole(role);
  if (!/^[0-9a-f-]{36}$/i.test(courseId)) notFound();
  const supabase = await createClient();
  const { data: allowed } = await supabase.rpc("can_manage_course", { p_course: courseId });
  if (!allowed) notFound();
  const data = await getCourseWithModules(supabase, courseId);
  if (!data) notFound();
  return { user, supabase, ...data };
}

export async function CourseManagePage({
  role,
  courseId,
  tab,
  actions,
  aside,
}: {
  role: StaffRole;
  courseId: string;
  tab?: string;
  actions?: ReactNode;
  aside?: ReactNode;
}) {
  const { supabase, course, modules } = await loadManageable(role, courseId);
  const base = `/${role}/courses/${courseId}`;
  const current = tab === "students" ? "students" : "content";
  const overview = (await getCourseOverview(supabase)).get(courseId);
  const lessonCount = modules.reduce((s, m) => s + m.lessons.length, 0);
  const minutes = modules.reduce((s, m) => s + m.lessons.reduce((t, l) => t + l.duration, 0), 0);
  const tone = toneOf(course.color);

  const stats = [
    { label: "Students", value: overview?.students ?? 0, icon: Users },
    { label: "Modules", value: modules.length, icon: Layers },
    { label: "Lessons", value: lessonCount, icon: BookOpen },
    { label: "Hours", value: (minutes / 60).toFixed(1), icon: Clock3 },
  ];

  return (
    <>
      <PageHeader title={course.title} subtitle={`${course.code} · Course management`} backHref={`/${role}/courses`} action={actions} />
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card className="p-5">
            <div className="flex items-start gap-4">
              <span className={cn("flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl [&_svg]:h-7 [&_svg]:w-7", tone.bg, tone.text)}>
                <CourseIcon icon={course.icon} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-semibold text-ink">{course.title}</h2>
                  {course.status !== "active" ? <Badge tone={course.status === "draft" ? "orange" : "gray"}>{course.status}</Badge> : null}
                </div>
                <p className="mt-1 text-sm leading-relaxed text-muted">{course.description || "No description yet."}</p>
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
            <div className="mt-4">
              <div className="mb-1.5 flex justify-between text-xs">
                <span className="text-muted">Average student progress</span>
                <span className={cn("font-semibold", tone.text)}>{overview?.averageProgress ?? 0}%</span>
              </div>
              <ProgressBar value={overview?.averageProgress ?? 0} barClassName={tone.bar} className="bg-[#f1f1f7]" label="Average progress" />
            </div>
          </Card>

          <TabLinks
            tabs={[
              { label: "Content", href: base, active: current === "content", count: lessonCount },
              { label: "Students", href: `${base}?tab=students`, active: current === "students", count: overview?.students ?? 0 },
            ]}
          />

          {current === "content" ? (
            <div className="space-y-4">
              {modules.length === 0 ? <EmptyState icon={<Layers />} title="No modules yet" description="Add a module, then add lessons to it." /> : null}
              {modules.map((m, index) => (
                <Card key={m.id} className="p-4 sm:p-5">
                  <ModuleHeader
                    courseId={courseId}
                    basePath={base}
                    index={index}
                    count={modules.length}
                    module={{ id: m.id, title: m.title, description: m.description, lessons: m.lessons.length, minutes: m.lessons.reduce((t, l) => t + l.duration, 0) }}
                  />
                  {m.lessons.length ? (
                    <ol className="mt-4 divide-y divide-line/70 rounded-xl border border-line/70">
                      {m.lessons.map((l, li) => (
                        <li key={l.id} className="flex items-center gap-3 px-3 py-2.5">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-xs font-semibold text-primary">{li + 1}</span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-ink">{l.title}</p>
                            <p className="flex items-center gap-2 text-[11px] text-muted">
                              {l.duration} min
                              {l.video_url ? (
                                <span className="flex items-center gap-1 text-primary">
                                  <PlayCircle className="h-3 w-3" /> Video
                                </span>
                              ) : null}
                            </p>
                          </div>
                          <LessonControls courseId={courseId} lessonId={l.id} title={l.title} index={li} count={m.lessons.length} editHref={`${base}/lessons/${l.id}/edit`} />
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="mt-3 rounded-xl border border-dashed border-line p-4 text-center text-xs text-muted">No lessons in this module yet.</p>
                  )}
                </Card>
              ))}
              <AddModule courseId={courseId} />
            </div>
          ) : (
            <CourseStudents role={role} courseId={courseId} />
          )}
        </div>
        <div className="space-y-5">
          {aside}
          <Card className="p-5">
            <p className="text-sm font-semibold text-ink">Quick links</p>
            <div className="mt-3 grid gap-2 text-[13px] font-medium">
              <Link href={`/${role}/assignments?course=${courseId}`} className="rounded-xl border border-line px-3.5 py-2.5 text-ink hover:bg-primary-50">Assignments</Link>
              <Link href={`/${role}/live-classes?course=${courseId}`} className="rounded-xl border border-line px-3.5 py-2.5 text-ink hover:bg-primary-50">Live classes</Link>
              <Link href={`/${role}/resources?course=${courseId}`} className="rounded-xl border border-line px-3.5 py-2.5 text-ink hover:bg-primary-50">Resources</Link>
              <Link href={`/${role}/grades?course=${courseId}`} className="rounded-xl border border-line px-3.5 py-2.5 text-ink hover:bg-primary-50">Gradebook</Link>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}

async function CourseStudents({ role, courseId }: { role: StaffRole; courseId: string }) {
  const supabase = await createClient();
  const [{ data }, progress] = await Promise.all([
    supabase
      .from("enrollments")
      .select("status, enrollment_date, student:profiles!enrollments_student_id_fkey(id, full_name, avatar_url, email)")
      .eq("course_id", courseId)
      .neq("status", "dropped"),
    getCourseProgress(supabase, { courseId }),
  ]);
  type Row = { status: string; student: { id: string; full_name: string; avatar_url: string | null; email: string } | null };
  const rows = ((data ?? []) as unknown as Row[]).filter((r) => r.student);
  const byStudent = new Map(progress.map((p) => [p.student_id, p]));
  rows.sort((a, b) => a.student!.full_name.localeCompare(b.student!.full_name));
  if (!rows.length) return <EmptyState icon={<Users />} title="No students enrolled" />;
  return (
    <Card className="divide-y divide-line/70 p-2">
      {rows.map(({ student, status }) => {
        const p = byStudent.get(student!.id);
        return (
          <Link key={student!.id} href={`/${role}/students/${student!.id}`} className="flex items-center gap-3 rounded-xl p-3 hover:bg-primary-50/60">
            <Avatar name={student!.full_name} src={student!.avatar_url} size={40} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink">{student!.full_name}</p>
              <p className="truncate text-xs text-muted">
                {p?.completed_lessons ?? 0}/{p?.total_lessons ?? 0} lessons
                {p?.last_activity ? ` · active ${relativeTime(p.last_activity)}` : ""}
                {status === "completed" ? " · Completed" : ""}
              </p>
            </div>
            <div className="hidden w-32 sm:block">
              <ProgressBar value={p?.progress ?? 0} label={`${student!.full_name} progress`} />
            </div>
            <span className="w-10 text-right text-sm font-semibold text-primary">{p?.progress ?? 0}%</span>
            <Eye className="h-4 w-4 text-muted" />
          </Link>
        );
      })}
    </Card>
  );
}

export async function LessonEditorPage({
  role,
  courseId,
  lessonId,
  moduleId,
}: {
  role: StaffRole;
  courseId: string;
  lessonId?: string;
  moduleId?: string;
}) {
  const { course, modules } = await loadManageable(role, courseId);
  const base = `/${role}/courses/${courseId}`;
  if (!modules.length) {
    return (
      <>
        <PageHeader title="New Lesson" backHref={base} />
        <EmptyState
          icon={<Layers />}
          title="Add a module first"
          description="Lessons live inside modules."
          action={<ButtonLink href={base}>Back to course</ButtonLink>}
        />
      </>
    );
  }
  const lesson = lessonId ? modules.flatMap((m) => m.lessons).find((l) => l.id === lessonId) : undefined;
  if (lessonId && !lesson) notFound();
  return (
    <>
      <PageHeader title={lesson ? "Edit Lesson" : "New Lesson"} subtitle={course.title} backHref={base} />
      <Card className="max-w-3xl p-5 sm:p-6">
        <LessonForm
          courseId={courseId}
          returnTo={base}
          modules={modules.map((m) => ({ id: m.id, title: m.title }))}
          defaults={
            lesson
              ? { id: lesson.id, moduleId: lesson.module_id, title: lesson.title, content: lesson.content, videoUrl: lesson.video_url, duration: lesson.duration }
              : { moduleId: modules.some((m) => m.id === moduleId) ? moduleId! : modules[modules.length - 1].id, title: "", content: "", videoUrl: null, duration: 30 }
          }
        />
      </Card>
    </>
  );
}
