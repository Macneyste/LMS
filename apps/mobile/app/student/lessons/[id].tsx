import { useEffect, useRef } from "react";
import { Alert, Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEvent } from "expo";
import { useVideoPlayer, VideoView } from "expo-video";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CloudDownload, ExternalLink, FileText, HardDriveDownload } from "lucide-react-native";
import type { LessonDetail } from "@learnova/shared-types";
import { colors } from "@learnova/design-tokens";
import { QueryView, Screen } from "@/components/screen";
import { Body, Button, Card, Heading, Muted, Row } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { openDownload, saveForOffline, useDownloads } from "@/lib/offline";

export default function LessonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const lesson = useQuery({ queryKey: ["lessons", id], queryFn: () => api.content.lesson(id) });
  return (
    <Screen title="Lesson" back>
      <QueryView query={lesson}>{(l) => <Lesson l={l} />}</QueryView>
    </Screen>
  );
}

/** Uploaded videos play in-app from a short-lived signed URL; YouTube and Vimeo links open in the browser. */
function useVideoSource(l: LessonDetail) {
  return useQuery({
    queryKey: ["lessons", l.id, "video"],
    enabled: Boolean(l.videoFileId || l.videoSource),
    staleTime: 4 * 60_000,
    queryFn: async () => {
      if (l.videoFileId) return { kind: "file" as const, url: (await api.files.signedUrl(l.videoFileId)).url };
      const src = l.videoSource ?? "";
      if (/youtube\.com|youtu\.be|vimeo\.com/.test(src)) return { kind: "external" as const, url: src };
      return { kind: "file" as const, url: src };
    },
  });
}

function Lesson({ l }: { l: LessonDetail }) {
  const qc = useQueryClient();
  const video = useVideoSource(l);
  const done = l.progress?.completed ?? false;
  const complete = useMutation({
    mutationFn: () => api.content.complete(l.id),
    onSuccess: () => {
      for (const key of ["lessons", "courses", "progress", "dashboard", "achievements"]) void qc.invalidateQueries({ queryKey: [key] });
    },
    onError: (e) => Alert.alert("Could not mark complete", errorMessage(e)),
  });

  return (
    <View className="gap-4">
      {video.data?.kind === "file" ? (
        <Player url={video.data.url} lessonId={l.id} startAt={l.progress?.lastPosition ?? 0} />
      ) : video.data?.kind === "external" ? (
        <Button variant="secondary" icon={<ExternalLink color={colors.ink} size={18} />} onPress={() => void WebBrowser.openBrowserAsync(video.data!.url)}>
          Watch video
        </Button>
      ) : null}

      <Card className="gap-2">
        <Muted>{`${l.module.course.title} · ${l.module.title}`}</Muted>
        <Heading className="text-[18px]">{l.title}</Heading>
        {l.description ? <Body>{l.description}</Body> : null}
        {l.content ? <Body className="mt-2 leading-6">{l.content}</Body> : null}
      </Card>

      {l.resources.length ? <Resources l={l} /> : null}

      <Button onPress={() => complete.mutate()} loading={complete.isPending} disabled={done} icon={done ? <CheckCircle2 color="#fff" size={18} /> : undefined}>
        {done ? "Completed" : "Mark as complete"}
      </Button>
      <View className="flex-row gap-3">
        {l.previous ? (
          <Button variant="secondary" className="flex-1" onPress={() => router.replace(`/student/lessons/${l.previous!.id}`)}>
            Previous
          </Button>
        ) : null}
        {l.next ? (
          <Button variant="ghost" className="flex-1" onPress={() => router.replace(`/student/lessons/${l.next!.id}`)}>
            Next lesson
          </Button>
        ) : null}
      </View>
    </View>
  );
}

/** expo-video player that saves the watch position every 15 seconds and when playback stops. */
function Player({ url, lessonId, startAt }: { url: string; lessonId: string; startAt: number }) {
  const player = useVideoPlayer(url, (p) => {
    p.timeUpdateEventInterval = 5;
    if (startAt > 0) p.currentTime = startAt;
  });
  const { isPlaying } = useEvent(player, "playingChange", { isPlaying: player.playing });
  const lastSaved = useRef(0);

  useEffect(() => {
    const save = () => {
      const position = Math.floor(player.currentTime);
      if (Math.abs(position - lastSaved.current) < 5) return;
      lastSaved.current = position;
      void api.content.saveProgress(lessonId, { position, watchedSeconds: position, duration: Math.floor(player.duration || 0) || undefined }).catch(() => undefined);
    };
    const sub = player.addListener("timeUpdate", ({ currentTime }) => {
      if (currentTime - lastSaved.current >= 15) save();
    });
    if (!isPlaying) save();
    return () => sub.remove();
  }, [player, lessonId, isPlaying]);

  return (
    <View className="overflow-hidden rounded-card bg-night">
      <VideoView player={player} style={{ width: "100%", aspectRatio: 16 / 9 }} fullscreenOptions={{ enable: true }} allowsPictureInPicture nativeControls />
    </View>
  );
}

type LessonResource = LessonDetail["resources"][number];

/** Lesson resources. Files can be saved to the device and then open without a connection. */
function Resources({ l }: { l: LessonDetail }) {
  const downloads = useDownloads();
  const saved = new Map((downloads.data ?? []).map((d) => [d.fileId, d]));
  const save = useMutation({
    mutationFn: (r: LessonResource) =>
      saveForOffline({ fileId: r.file!.id, title: r.title, courseTitle: l.module.course.title, name: r.file!.originalName, mimeType: r.file!.mimeType, size: r.file!.size }),
    onSuccess: (d) => Alert.alert("Saved for offline", `${d.title} is in Downloads on your profile.`),
    onError: (e) => Alert.alert("Download failed", errorMessage(e)),
  });

  const open = async (r: LessonResource) => {
    try {
      const local = r.file ? saved.get(r.file.id) : undefined;
      if (local) return await openDownload(local);
      const url = r.file ? (await api.files.signedUrl(r.file.id)).url : r.url;
      if (url) await WebBrowser.openBrowserAsync(url);
    } catch (e) {
      Alert.alert("Resource not available", errorMessage(e));
    }
  };

  return (
    <Card className="gap-2">
      <Heading className="text-[15px]">Resources</Heading>
      {l.resources.map((r) => {
        const offline = r.file ? saved.has(r.file.id) : false;
        const saving = save.isPending && save.variables?.id === r.id;
        return (
          <Row key={r.id} className="p-3" accessibilityLabel={offline ? `${r.title}, saved on this device` : r.title} onPress={() => void open(r)}>
            <FileText color={colors.primary} size={18} />
            <Body className="flex-1 font-medium text-ink">{r.title}</Body>
            {r.file ? (
              offline ? (
                <View accessible accessibilityLabel="Saved offline" className="h-9 w-9 items-center justify-center">
                  <HardDriveDownload color={colors.success600} size={18} />
                </View>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Save ${r.title} for offline reading`}
                  accessibilityState={{ busy: saving }}
                  disabled={save.isPending}
                  onPress={() => save.mutate(r)}
                  hitSlop={8}
                  className="h-9 w-9 items-center justify-center rounded-[12px]"
                  style={{ opacity: save.isPending && !saving ? 0.5 : 1 }}
                >
                  <CloudDownload color={saving ? colors.mutedLight : colors.primary} size={18} />
                </Pressable>
              )
            ) : null}
          </Row>
        );
      })}
    </Card>
  );
}
