import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, ClipboardList, FolderOpen, Megaphone, PlayCircle } from "lucide-react";
import { CourseIcon } from "@/components/icons";
import { ModuleList } from "@/components/courses/module-list";
import { PageHeader } from "@/components/layout/page-header";
import { Avatar } from "@/components/ui/avatar";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader, ViewAllLink } from "@/components/ui/card";
import { IconBox } from "@/components/ui/icon-box";
import { ProgressBar } from "@/components/ui/progress-bar";
import { requireRole } from "@/lib/auth";
import { getClassesBetween, getCourseProgress, getTeachersByCourse } from "@/lib/data/common";
import { getCourseWithModules, getLessonProgressMap } from "@/lib/data/courses";
import { formatDate, formatDateTime, relativeTime } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import type { Announcement, Assignment, Resource } from "@/lib/types";
import { fileHref, shortTeacherName, toneOf } from "@/lib/utils";

export const metadata: Metadata = { title: "Course Details" };

export default async function CourseDetailsPage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  const user = await requireRole("student");
  const supabase = await createClient();
  const data = await getCourseWithModules(supabase, courseId);
  if (!data) notFound();
  const { course, modules } = data;
  const lessonIds = modules.flatMap((m) => m.lessons.map((l) => l.id));
  const now = new Date();

  const [progressMap, progressRows, teachers, upcoming, { data: announcements }, { data: resources }, { data: assignments }] =
    await Promise.all([
      getLessonProgressMap(supabase, user.id, lessonIds),
      getCourseProgress(supabase, { studentId: user.id, courseId }),
      getTeachersByCourse(supabase, [courseId]),
      getClassesBetween(supabase, now, new Date(now.getTime() + 30 * 86_400_000), { courseIds: [courseId] }),
      supabase.from("announcements").select("*").eq("course_id", courseId).order("created_at", { ascending: false }).limit(3),
      supabase.from("resources").select("*").eq("course_id", courseId).order("created_at", { ascending: false }).limit(4),
      supabase.from("assignments").select("*").eq("course_id", courseId).gte("due_date", now.toISOString()).order("due_date").limit(3),
    ]);

  const progress = progressRows[0]?.progress ?? 0;
  const teacher = teachers.get(courseId)?.[0];
  const tone = toneOf(course.color);
  const allLessons = modules.flatMap((m) => m.lessons);
  const resume =
    allLessons.find((l) => progressMap.get(l.id) && !progressMap.get(l.id)!.completed) ??
    allLessons.find((l) => !progressMap.get(l.id)?.completed) ??
    allLessons[0];
  const tz = user.timeZone;

  return (
    <>
      <PageHeader title={course.title} subtitle={course.code} backHref="/student/courses" />
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card className="p-5 sm:p-6">
            <div className="flex items-start gap-4">
              <IconBox tone={course.color} size="lg">
                <CourseIcon icon={course.icon} />
              </IconBox>
              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-semibold text-ink">{course.title}</h2>
                <p className="mt-1 text-sm leading-relaxed text-muted">{course.description}</p>
              </div>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
              {teacher ? (
                <div className="flex items-center gap-2.5">
                  <Avatar name={teacher.full_name} src={teacher.avatar_url} size={32} />
                  <div>
                    <p className="text-[13px] font-semibold text-ink">{shortTeacherName(teacher.full_name)}</p>
                    <p className="text-xs text-muted">Instructor</p>
                  </div>
                </div>
              ) : null}
              <div className="min-w-[180px] flex-1">
                <div className="mb-1.5 flex justify-between text-xs">
                  <span className="text-muted">{progressRows[0]?.completed_lessons ?? 0} of {allLessons.length} lessons</span>
                  <span className={`font-semibold ${tone.text}`}>{progress}%</span>
                </div>
                <ProgressBar value={progress} barClassName={tone.bar} className="bg-[#f1f1f7]" />
              </div>
              {resume ? (
                <ButtonLink href={`/student/courses/${courseId}/lessons/${resume.id}`}>
                  <PlayCircle className="h-4 w-4" /> {progress > 0 ? "Continue" : "Start"} learning
                </ButtonLink>
              ) : null}
            </div>
          </Card>

          <section>
            <h2 className="mb-3 text-base font-semibold text-ink">Course Modules</h2>
            <ModuleList
              modules={modules}
              progress={progressMap}
              lessonHref={(id) => `/student/courses/${courseId}/lessons/${id}`}
            />
          </section>
        </div>

        <div className="space-y-5">
          <Card className="p-5">
            <CardHeader title="Upcoming Classes" icon={<CalendarDays />} action={<ViewAllLink href="/student/live-classes" />} />
            <ul className="mt-3 divide-y divide-line">
              {upcoming.slice(0, 3).map((c) => (
                <li key={c.id}>
                  <Link href={`/student/live-classes/${c.id}`} className="block py-2.5 hover:text-primary">
                    <p className="text-sm font-medium text-ink">{c.title}</p>
                    <p className="text-xs text-muted">{formatDateTime(c.start_time, tz)}</p>
                  </Link>
                </li>
              ))}
              {upcoming.length === 0 ? <li className="py-3 text-xs text-muted">No upcoming classes.</li> : null}
            </ul>
          </Card>

          <Card className="p-5">
            <CardHeader title="Assignments" icon={<ClipboardList />} action={<ViewAllLink href="/student/assignments" />} />
            <ul className="mt-3 divide-y divide-line">
              {((assignments ?? []) as Assignment[]).map((a) => (
                <li key={a.id}>
                  <Link href={`/student/assignments/${a.id}`} className="block py-2.5">
                    <p className="text-sm font-medium text-ink">{a.title}</p>
                    <p className="text-xs text-muted">Due: {formatDate(a.due_date, tz)}</p>
                  </Link>
                </li>
              ))}
              {(assignments ?? []).length === 0 ? <li className="py-3 text-xs text-muted">Nothing due right now.</li> : null}
            </ul>
          </Card>

          <Card className="p-5">
            <CardHeader title="Resources" icon={<FolderOpen />} action={<ViewAllLink href={`/student/resources?course=${courseId}`} />} />
            <ul className="mt-3 divide-y divide-line">
              {((resources ?? []) as Resource[]).map((r) => (
                <li key={r.id}>
                  <a href={fileHref(r.file_url)} target="_blank" rel="noreferrer" className="block py-2.5">
                    <p className="text-sm font-medium text-ink hover:text-primary">{r.title}</p>
                    <p className="text-xs uppercase text-muted">{r.file_type}</p>
                  </a>
                </li>
              ))}
              {(resources ?? []).length === 0 ? <li className="py-3 text-xs text-muted">No resources yet.</li> : null}
            </ul>
          </Card>

          <Card className="p-5">
            <CardHeader title="Announcements" icon={<Megaphone />} />
            <ul className="mt-3 space-y-3">
              {((announcements ?? []) as Announcement[]).map((a) => (
                <li key={a.id} className="rounded-xl bg-background p-3">
                  <p className="text-sm font-semibold text-ink">{a.title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted">{a.content}</p>
                  <p className="mt-1.5 text-[11px] text-muted-light">{relativeTime(a.created_at)}</p>
                </li>
              ))}
              {(announcements ?? []).length === 0 ? <li className="text-xs text-muted">No announcements.</li> : null}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
