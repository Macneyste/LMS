"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CheckCircle2 } from "lucide-react";
import { completeLesson } from "@/lib/actions/learning";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { VideoPlayer } from "./video-player";

export function LessonPlayer({
  lessonId,
  courseId,
  videoSrc,
  embed,
  startAt,
  completed,
  nextHref,
}: {
  lessonId: string;
  courseId: string;
  videoSrc: string | null;
  embed: boolean;
  startAt: number;
  completed: boolean;
  nextHref: string | null;
}) {
  const router = useRouter();
  const [done, setDone] = useState(completed);
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  const markComplete = () =>
    start(async () => {
      const result = await completeLesson(lessonId, courseId);
      setMessage(result.message ?? null);
      if (result.ok) {
        setDone(true);
        router.refresh();
      }
    });

  return (
    <div>
      {videoSrc ? (
        embed ? (
          <iframe
            src={videoSrc}
            title="Lesson video"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="aspect-video w-full rounded-card bg-ink"
          />
        ) : (
          <VideoPlayer src={videoSrc} lessonId={lessonId} startAt={startAt} onComplete={() => !done && markComplete()} />
        )
      ) : null}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {done ? (
          <span className="inline-flex h-11 items-center gap-2 rounded-xl bg-success-light px-4 text-sm font-semibold text-success-600">
            <CheckCircle2 className="h-4 w-4" /> Completed
          </span>
        ) : (
          <Button onClick={markComplete} disabled={pending}>
            {pending ? <Spinner /> : <CheckCircle2 className="h-4 w-4" />} Mark as complete
          </Button>
        )}
        {nextHref ? (
          <Button variant="outline" onClick={() => router.push(nextHref)}>
            Next lesson
          </Button>
        ) : null}
        {message ? <span className="text-[13px] text-muted">{message}</span> : null}
      </div>
    </div>
  );
}
