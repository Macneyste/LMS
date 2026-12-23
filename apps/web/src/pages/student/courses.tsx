import { Link, useParams, useSearchParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, ClipboardList, Clock, FolderOpen, Megaphone, PlayCircle } from "lucide-react";
import { CourseCard } from "@/components/courses/course-card";
import { videoSourceOf, VideoPlayer } from "@/components/courses/lesson-player";
import { minutes, ModuleList } from "@/components/courses/module-list";
import { CourseIcon } from "@/components/icons";
import { PageHeader } from "@/components/layout/page-header";
import { useShell } from "@/components/layout/shell-context";
import { CourseRow } from "@/components/student/course-row";
import { Avatar } from "@/components/ui/avatar";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardHeader, ViewAllLink } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { IconBox } from "@/components/ui/icon-box";
import { ProgressBar } from "@/components/ui/progress-bar";
import { QueryState } from "@/components/ui/query-state";
import { Spinner } from "@/components/ui/spinner";
import { TabLinks } from "@/components/ui/tabs";
import { api, errorMessage } from "@/lib/api";
import { formatDate, formatDateTime, relativeTime } from "@/lib/dates";
import { shortTeacherName, toneOf } from "@/lib/utils";

export function StudentCoursesPage() {
  const [params] = useSearchParams();
  const tab = params.get("tab") === "completed" ? "completed" : "active";
  const courses = useQuery({ queryKey: ["courses", "mine"], queryFn: () => api.courses.list({ pageSize: 100 }), select: (p) => p.data });

  return (
    <>
      <PageHeader title="My Courses" subtitle={courses.data ? `${courses.data.length} courses enrolled` : undefined} backHref="/student/dashboard" />
      <QueryState query={courses}>
        {(all) => {
          const active = all.filter((c) => c.enrollment?.status !== "COMPLETED");
          const completed = all.filter((c) => c.enrollment?.status === "COMPLETED");
          const list = tab === "completed" ? completed : active;
          return (
            <>
              <TabLinks
                className="mb-5"
                tabs={[
                  { label: "In Progress", href: "/student/courses?tab=active", active: tab === "active", count: active.length },
                  { label: "Completed", href: "/student/courses?tab=completed", active: tab === "completed", count: completed.length },
                ]}
              />
              {list.length === 0 ? (
                <EmptyState icon={<BookOpen />} title="No courses here yet" />
              ) : (
                <>
                  <div className="space-y-3 md:hidden">
                    {list.map((c) => (
                      <CourseRow key={c.id} href={`/student/courses/${c.id}`} title={c.title} teacher={c.teacherName} progress={c.progress ?? 0} color={c.color} icon={c.icon} />
                    ))}
                  </div>
                  <div className="hidden gap-5 md:grid md:grid-cols-2 xl:grid-cols-3">
                    {list.map((c) => {
                      const teacher = c.teachers.find((t) => t.isPrimary) ?? c.teachers[0];
                      return (
                        <CourseCard
                          key={c.id}
                          href={`/student/courses/${c.id}`}
                          title={c.title}
                          code={c.code}
                          description={c.description ?? undefined}
                          color={c.color}
                          icon={c.icon}
                          progress={c.progress ?? 0}
                          meta={`${c.completedLessons ?? 0}/${c.totalLessons ?? 0} lessons`}
                          teacherName={teacher?.fullName}
                          teacherAvatar={teacher?.avatarUrl}
                        />
                      );
                    })}
                  </div>
                </>
              )}
            </>
          );
        }}
      </QueryState>
    </>
  );
}

export function StudentCourseDetailPage() {
  const { courseId = "" } = useParams();
  const { user } = useShell();
  const course = useQuery({ queryKey: ["courses", courseId], queryFn: () => api.courses.get(courseId) });
  const classes = useQuery({ queryKey: ["live-classes", { courseId, scope: "upcoming" }], queryFn: () => api.liveClasses.list({ courseId, scope: "upcoming", pageSize: 3 }), select: (p) => p.data });
  const assignments = useQuery({ queryKey: ["assignments", { courseId, tab: "pending" }], queryFn: () => api.assignments.list({ courseId, tab: "pending", pageSize: 4 }), select: (p) => p.data });
  const resources = useQuery({ queryKey: ["resources", { courseId }], queryFn: () => api.resources.list({ courseId, pageSize: 4 }), select: (p) => p.data });
  const announcements = useQuery({ queryKey: ["announcements", { courseId }], queryFn: () => api.announcements.list({ courseId, pageSize: 3 }), select: (p) => p.data });

  return (
    <QueryState query={course}>
      {(c) => {
        const tone = toneOf(c.color);
        const teacher = c.teachers.find((t) => t.isPrimary) ?? c.teachers[0];
        const lessons = c.modules.flatMap((m) => m.lessons);
        const progress = Math.round(c.progress?.progressPercentage ?? 0);
        const resume = lessons.find((l) => l.id === c.progress?.lastLessonId && !l.progress?.completed) ?? lessons.find((l) => !l.progress?.completed) ?? null;
        return (
          <>
            <PageHeader title={c.title} subtitle={c.code} backHref="/student/courses" />
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <div className="space-y-5 lg:col-span-2">
                <Card className="p-5 sm:p-6">
                  <div className="flex items-start gap-4">
                    <IconBox tone={c.color} size="lg">
                      <CourseIcon icon={c.icon} />
                    </IconBox>
                    <div className="min-w-0 flex-1">
                      <h2 className="text-lg font-semibold text-ink">{c.title}</h2>
                      <p className="mt-1 text-sm leading-relaxed text-muted">{c.description}</p>
                    </div>
                  </div>
                  <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
                    {teacher ? (
                      <div className="flex items-center gap-2.5">
                        <Avatar name={teacher.fullName} src={teacher.avatarUrl} size={32} />
                        <div>
                          <p className="text-[13px] font-semibold text-ink">{teacher.displayName || shortTeacherName(teacher.fullName)}</p>
                          <p className="text-xs text-muted">Instructor</p>
                        </div>
                      </div>
                    ) : null}
                    <div className="min-w-[180px] flex-1">
                      <div className="mb-1.5 flex justify-between text-xs">
                        <span className="text-muted">
                          {c.progress?.completedLessons ?? 0} of {lessons.length} lessons
                        </span>
                        <span className={`font-semibold ${tone.text}`}>{progress}%</span>
                      </div>
                      <ProgressBar value={progress} barClassName={tone.bar} className="bg-[#f1f1f7]" />
                    </div>
                    {resume ? (
                      <ButtonLink to={`/student/lessons/${resume.id}`}>
                        <PlayCircle className="h-4 w-4" /> {progress > 0 ? "Continue" : "Start"} learning
                      </ButtonLink>
                    ) : null}
                  </div>
                </Card>

                <section>
                  <h2 className="mb-3 text-base font-semibold text-ink">Course Modules</h2>
                  {c.modules.length ? (
                    <ModuleList modules={c.modules} lessonHref={(id) => `/student/lessons/${id}`} />
                  ) : (
                    <Card className="p-5">
                      <EmptyState icon={<BookOpen />} title="No lessons published yet" />
                    </Card>
                  )}
                </section>
              </div>

              <div className="space-y-5">
                <Card className="p-5">
                  <CardHeader title="Upcoming Classes" icon={<CalendarDays />} action={<ViewAllLink href="/student/live-classes" />} />
                  <ul className="mt-3 divide-y divide-line">
                    {(classes.data ?? []).map((lc) => (
                      <li key={lc.id}>
                        <Link to={`/student/live-classes/${lc.id}`} className="block py-2.5 hover:text-primary">
                          <p className="text-sm font-medium text-ink">{lc.title}</p>
                          <p className="text-xs text-muted">{formatDateTime(lc.startTime, user.timeZone)}</p>
                        </Link>
                      </li>
                    ))}
                    {classes.data?.length === 0 ? <li className="py-3 text-xs text-muted">No upcoming classes.</li> : null}
                  </ul>
                </Card>

                <Card className="p-5">
                  <CardHeader title="Assignments" icon={<ClipboardList />} action={<ViewAllLink href="/student/assignments" />} />
                  <ul className="mt-3 divide-y divide-line">
                    {(assignments.data ?? []).map((a) => (
                      <li key={a.id}>
                        <Link to={`/student/assignments/${a.id}`} className="block py-2.5">
                          <p className="text-sm font-medium text-ink">{a.title}</p>
                          <p className="text-xs text-muted">Due: {formatDate(a.dueDate, user.timeZone)}</p>
                        </Link>
                      </li>
                    ))}
                    {assignments.data?.length === 0 ? <li className="py-3 text-xs text-muted">Nothing due right now.</li> : null}
                  </ul>
                </Card>

                <Card className="p-5">
                  <CardHeader title="Resources" icon={<FolderOpen />} action={<ViewAllLink href={`/student/resources?course=${c.id}`} />} />
                  <ul className="mt-3 divide-y divide-line">
                    {(resources.data ?? []).map((r) => (
                      <li key={r.id} className="py-2.5">
                        <p className="text-sm font-medium text-ink">{r.title}</p>
                        <p className="text-xs uppercase text-muted">{r.type.toLowerCase()}</p>
                      </li>
                    ))}
                    {resources.data?.length === 0 ? <li className="py-3 text-xs text-muted">No resources yet.</li> : null}
                  </ul>
                </Card>

                <Card className="p-5">
                  <CardHeader title="Announcements" icon={<Megaphone />} />
                  <ul className="mt-3 space-y-3">
                    {(announcements.data ?? []).map((a) => (
                      <li key={String(a.id)} className="rounded-xl bg-background p-3">
                        <p className="text-sm font-semibold text-ink">{String(a.title)}</p>
                        <p className="mt-1 text-xs leading-relaxed text-muted">{String(a.body ?? "")}</p>
                        <p className="mt-1.5 text-[11px] text-muted-light">{relativeTime(String(a.createdAt))}</p>
                      </li>
                    ))}
                    {announcements.data?.length === 0 ? <li className="text-xs text-muted">No announcements.</li> : null}
                  </ul>
                </Card>
              </div>
            </div>
          </>
        );
      }}
    </QueryState>
  );
}

export function StudentLessonPage() {
  const { lessonId = "" } = useParams();
  const qc = useQueryClient();
  const lesson = useQuery({ queryKey: ["lessons", lessonId], queryFn: () => api.content.lesson(lessonId) });
  const courseId = lesson.data?.module.course.id;
  const course = useQuery({ queryKey: ["courses", courseId], queryFn: () => api.courses.get(courseId!), enabled: Boolean(courseId) });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["lessons", lessonId] });
    void qc.invalidateQueries({ queryKey: ["courses"] });
    void qc.invalidateQueries({ queryKey: ["dashboard"] });
    void qc.invalidateQueries({ queryKey: ["progress"] });
  };
  const save = useMutation({ mutationFn: (p: { position: number; watchedSeconds: number; duration: number }) => api.content.saveProgress(lessonId, p), onSuccess: refresh });
  const complete = useMutation({ mutationFn: () => api.content.complete(lessonId), onSuccess: refresh });

  return (
    <QueryState query={lesson}>
      {(l) => {
        const video = videoSourceOf(l.videoSource);
        const done = Boolean(l.progress?.completed) || complete.isSuccess;
        const all = course.data?.modules.flatMap((m) => m.lessons) ?? [];
        const index = all.findIndex((x) => x.id === l.id);
        return (
          <>
            <PageHeader title={l.title} subtitle={`${l.module.course.title} · ${l.module.title}`} backHref={`/student/courses/${l.module.course.id}`} />
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <div className="lg:col-span-2">
                {video ? (
                  video.kind === "embed" ? (
                    <iframe
                      src={video.src}
                      title="Lesson video"
                      allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      className="aspect-video w-full rounded-card bg-ink"
                    />
                  ) : (
                    <VideoPlayer
                      key={l.id}
                      src={video.src}
                      startAt={l.progress?.lastPosition ?? 0}
                      onProgress={(p) => save.mutate(p)}
                      onEnded={() => !done && complete.mutate()}
                    />
                  )
                ) : null}
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  {done ? (
                    <span className="inline-flex h-11 items-center gap-2 rounded-xl bg-success-light px-4 text-sm font-semibold text-success-600">
                      <CheckCircle2 className="h-4 w-4" /> Completed
                    </span>
                  ) : (
                    <Button onClick={() => complete.mutate()} disabled={complete.isPending}>
                      {complete.isPending ? <Spinner /> : <CheckCircle2 className="h-4 w-4" />} Mark as complete
                    </Button>
                  )}
                  {l.next ? (
                    <ButtonLink variant="outline" to={`/student/lessons/${l.next.id}`}>
                      Next lesson
                    </ButtonLink>
                  ) : null}
                  {complete.isError ? <span className="text-[13px] text-danger">{errorMessage(complete.error)}</span> : null}
                </div>
                <Card className="mt-5 p-5 sm:p-6">
                  <div className="flex items-center gap-2 text-xs text-muted">
                    <Clock className="h-3.5 w-3.5" /> {minutes(l.duration)} min{index >= 0 ? ` · Lesson ${index + 1} of ${all.length}` : ""}
                  </div>
                  <h2 className="mt-2 text-lg font-semibold text-ink">{l.title}</h2>
                  <div className="mt-3 space-y-3 text-sm leading-relaxed text-ink-soft">
                    {(l.content ?? l.description ?? "")
                      .split(/\n{2,}/)
                      .filter(Boolean)
                      .map((para, i) => (
                        <p key={i} className="whitespace-pre-line">
                          {para}
                        </p>
                      ))}
                  </div>
                  {l.resources.length ? (
                    <div className="mt-5 border-t border-line pt-4">
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Lesson resources</p>
                      <ul className="space-y-1.5">
                        {l.resources.map((r) => (
                          <li key={r.id}>
                            <a
                              href={r.file ? `/api/v1/files/${r.file.id}/content` : r.url ?? "#"}
                              target="_blank"
                              rel="noreferrer"
                              className="text-sm font-medium text-primary hover:underline"
                            >
                              {r.title}
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  <div className="mt-6 flex items-center justify-between gap-3 border-t border-line pt-4">
                    {l.previous ? (
                      <Link to={`/student/lessons/${l.previous.id}`} className="inline-flex items-center gap-1 text-[13px] font-medium text-primary">
                        <ChevronLeft className="h-4 w-4" /> {l.previous.title}
                      </Link>
                    ) : (
                      <span />
                    )}
                    {l.next ? (
                      <Link to={`/student/lessons/${l.next.id}`} className="inline-flex items-center gap-1 text-right text-[13px] font-medium text-primary">
                        {l.next.title} <ChevronRight className="h-4 w-4" />
                      </Link>
                    ) : null}
                  </div>
                </Card>
              </div>
              <aside className="lg:sticky lg:top-6 lg:self-start">
                <h2 className="mb-3 text-base font-semibold text-ink">Course Content</h2>
                {course.data ? <ModuleList modules={course.data.modules} currentLessonId={l.id} lessonHref={(id) => `/student/lessons/${id}`} /> : null}
              </aside>
            </div>
          </>
        );
      }}
    </QueryState>
  );
}
