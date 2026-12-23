import { useEffect, useRef } from "react";
import { API_BASE } from "@/lib/api";

/** Resolve a lesson's video: API file routes go through the signed /files redirect. */
export function videoSourceOf(source: string | null | undefined) {
  if (!source) return null;
  if (source.startsWith("/files/")) return { kind: "file" as const, src: `${API_BASE}${source}` };
  if (source.startsWith("/api/")) return { kind: "file" as const, src: source };
  const yt = source.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([\w-]{11})/);
  if (yt) return { kind: "embed" as const, src: `https://www.youtube-nocookie.com/embed/${yt[1]}` };
  const vimeo = source.match(/vimeo\.com\/(\d+)/);
  if (vimeo) return { kind: "embed" as const, src: `https://player.vimeo.com/video/${vimeo[1]}` };
  return { kind: "file" as const, src: source };
}

/** HTML5 player that saves the watch position every few seconds and on pause/end. */
export function VideoPlayer({
  src,
  startAt = 0,
  onProgress,
  onEnded,
}: {
  src: string;
  startAt?: number;
  onProgress?: (p: { position: number; watchedSeconds: number; duration: number }) => void;
  onEnded?: () => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const lastSaved = useRef(0);
  const watched = useRef(0);
  const lastTime = useRef(0);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const onLoaded = () => {
      if (startAt > 0 && startAt < video.duration - 1) video.currentTime = startAt;
      lastTime.current = video.currentTime;
    };
    video.addEventListener("loadedmetadata", onLoaded);
    return () => video.removeEventListener("loadedmetadata", onLoaded);
  }, [startAt]);

  const save = (force = false) => {
    const video = ref.current;
    if (!onProgress || !video || !video.duration || Number.isNaN(video.duration)) return;
    const now = Date.now();
    if (!force && now - lastSaved.current < 10_000) return;
    lastSaved.current = now;
    const w = Math.round(watched.current);
    watched.current = 0;
    onProgress({ position: Math.floor(video.currentTime), watchedSeconds: w, duration: Math.round(video.duration) });
  };

  return (
    <video
      ref={ref}
      src={src}
      controls
      playsInline
      preload="metadata"
      className="aspect-video w-full rounded-card bg-ink"
      onTimeUpdate={(e) => {
        const t = e.currentTarget.currentTime;
        const delta = t - lastTime.current;
        // Count only normal playback, not seeking.
        if (delta > 0 && delta < 2) watched.current += delta;
        lastTime.current = t;
        save();
      }}
      onPause={() => save(true)}
      onEnded={() => {
        save(true);
        onEnded?.();
      }}
    />
  );
}
