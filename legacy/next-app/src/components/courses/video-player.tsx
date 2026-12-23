"use client";

import { useEffect, useRef } from "react";
import { saveLessonProgress } from "@/lib/actions/learning";

/** HTML5 player that resumes where the student stopped and saves progress. */
export function VideoPlayer({
  src,
  lessonId,
  startAt = 0,
  track = true,
  onComplete,
}: {
  src: string;
  lessonId: string;
  startAt?: number;
  track?: boolean;
  onComplete?: () => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const lastSaved = useRef(0);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const onLoaded = () => {
      if (startAt > 0 && startAt < video.duration - 1) video.currentTime = startAt;
    };
    video.addEventListener("loadedmetadata", onLoaded);
    return () => video.removeEventListener("loadedmetadata", onLoaded);
  }, [startAt]);

  const save = (force = false) => {
    const video = ref.current;
    if (!track || !video || !video.duration || Number.isNaN(video.duration)) return;
    const now = Date.now();
    if (!force && now - lastSaved.current < 8000) return;
    lastSaved.current = now;
    const percent = Math.min(100, (video.currentTime / video.duration) * 100);
    void saveLessonProgress({ lessonId, percent, position: Math.floor(video.currentTime) });
  };

  return (
    <video
      ref={ref}
      src={src}
      controls
      playsInline
      preload="metadata"
      className="aspect-video w-full rounded-card bg-ink"
      onTimeUpdate={() => save()}
      onPause={() => save(true)}
      onEnded={() => {
        save(true);
        onComplete?.();
      }}
    />
  );
}
