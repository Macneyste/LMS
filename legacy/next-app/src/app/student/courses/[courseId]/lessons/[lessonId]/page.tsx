import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight, Clock } from "lucide-react";
import { LessonPlayer } from "@/components/courses/complete-lesson-button";
import { ModuleList } from "@/components/courses/module-list";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { requireRole } from "@/lib/auth";
import { resolveFileUrl } from "@/lib/data/common";
import { getCourseWithModules, getLessonProgressMap, isEmbeddableVideo, toEmbedUrl } from "@/lib/data/courses";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Lesson" };

export default async function LessonPage({ params }: { params: Promise<{ courseId: string; lessonId: string }> }) {
  const { courseId, lessonId } = await params;
  const user = await requireRole("student");
  const supabase = await createClient();
  const data = await getCourseWithModules(supabase, courseId);
  if (!data) notFound();

  const lessons = data.modules.flatMap((m) => m.lessons.map((l) => ({ ...l, moduleTitle: m.title })));
  const index = lessons.findIndex((l) => l.id === lessonId);
  if (index === -1) notFound();
  const lesson = lessons[index];
  const prev = lessons[index - 1];
  const next = lessons[index + 1];

  const progressMap = await getLessonProgressMap(supabase, user.id, lessons.map((l) => l.id));
  const progress = progressMap.get(lessonId);
  const embed = lesson.video_url ? isEmbeddableVideo(lesson.video_url) : false;
  const videoSrc = lesson.video_url
    ? embed
      ? toEmbedUrl(lesson.video_url)
      : await resolveFileUrl(supabase, lesson.video_url)
    : null;

  return (
    <>
      <PageHeader title={lesson.title} subtitle={`${data.course.title} · ${lesson.moduleTitle}`} backHref={`/student/courses/${courseId}`} />
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <LessonPlayer
            lessonId={lesson.id}
            courseId={courseId}
            videoSrc={videoSrc}
            embed={embed}
            startAt={progress?.last_position ?? 0}
            completed={Boolean(progress?.completed)}
            nextHref={next ? `/student/courses/${courseId}/lessons/${next.id}` : null}
          />
          <Card className="mt-5 p-5 sm:p-6">
            <div className="flex items-center gap-2 text-xs text-muted">
              <Clock className="h-3.5 w-3.5" /> {lesson.duration} min · Lesson {index + 1} of {lessons.length}
            </div>
            <h2 className="mt-2 text-lg font-semibold text-ink">{lesson.title}</h2>
            <div className="mt-3 space-y-3 text-sm leading-relaxed text-ink-soft">
              {lesson.content
                .split(/\n{2,}/)
                .filter(Boolean)
                .map((para, i) => (
                  <p key={i} className="whitespace-pre-line">
                    {para}
                  </p>
                ))}
            </div>
            <div className="mt-6 flex items-center justify-between gap-3 border-t border-line pt-4">
              {prev ? (
                <Link href={`/student/courses/${courseId}/lessons/${prev.id}`} className="inline-flex items-center gap-1 text-[13px] font-medium text-primary">
                  <ChevronLeft className="h-4 w-4" /> {prev.title}
                </Link>
              ) : (
                <span />
              )}
              {next ? (
                <Link href={`/student/courses/${courseId}/lessons/${next.id}`} className="inline-flex items-center gap-1 text-right text-[13px] font-medium text-primary">
                  {next.title} <ChevronRight className="h-4 w-4" />
                </Link>
              ) : null}
            </div>
          </Card>
        </div>
        <aside className="lg:sticky lg:top-6 lg:self-start">
          <h2 className="mb-3 text-base font-semibold text-ink">Course Content</h2>
          <ModuleList
            modules={data.modules}
            progress={progressMap}
            lessonHref={(id) => `/student/courses/${courseId}/lessons/${id}`}
          />
        </aside>
      </div>
    </>
  );
}
