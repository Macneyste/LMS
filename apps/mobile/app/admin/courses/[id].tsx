import { Alert, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { COURSE_STATUS_LABELS } from "@learnova/constants";
import { tones } from "@learnova/design-tokens";
import { CourseIcon } from "@/components/icons";
import { QueryView, Screen } from "@/components/screen";
import { Avatar, Badge, Body, Button, Card, Heading, IconTile, Muted, ProgressBar, SectionHeader } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { formatDate, toneOf } from "@/lib/format";
import { useMe } from "@/lib/session";
import { courseStatusTone } from "@/lib/status";

/** Course summary with publishing controls. Editing content stays on the web app. */
export default function AdminCourseDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  const qc = useQueryClient();
  const course = useQuery({ queryKey: ["courses", id], queryFn: () => api.courses.get(id) });
  const refresh = () => void qc.invalidateQueries({ queryKey: ["courses"] });
  const publish = useMutation({
    mutationFn: (published: boolean) => api.courses.publish(id, published),
    onSuccess: refresh,
    onError: (e) => Alert.alert("Course not updated", errorMessage(e)),
  });
  const archive = useMutation({
    mutationFn: () => api.courses.archive(id),
    onSuccess: refresh,
    onError: (e) => Alert.alert("Course not archived", errorMessage(e)),
  });

  return (
    <Screen title="Course" back onRefresh={() => void course.refetch()} refreshing={course.isRefetching}>
      <QueryView query={course}>
        {(c) => {
          const tone = toneOf(c.color);
          const st = courseStatusTone[c.status];
          const lessons = c.modules.reduce((n, m) => n + m.lessons.length, 0);
          return (
            <View className="gap-4">
              <Card className="gap-3">
                <View className="flex-row items-center gap-3">
                  <IconTile bg={tone.bg} size={52}>
                    <CourseIcon icon={c.icon} color={tone.fg} size={24} />
                  </IconTile>
                  <View className="flex-1">
                    <Heading className="text-[17px]">{c.title}</Heading>
                    <Muted>{`${c.code} · ${c.credits} credits`}</Muted>
                  </View>
                  <Badge label={COURSE_STATUS_LABELS[c.status]} fg={st.fg} bg={st.bg} />
                </View>
                {c.description ? <Body>{c.description}</Body> : null}
                {c.startDate ? <Muted>{`${formatDate(`${c.startDate.slice(0, 10)}T12:00:00Z`, "UTC")}${c.endDate ? ` – ${formatDate(`${c.endDate.slice(0, 10)}T12:00:00Z`, "UTC")}` : ""}`}</Muted> : null}
                {c.averageProgress != null ? (
                  <View className="gap-1.5">
                    <View className="flex-row justify-between">
                      <Muted>Average student progress</Muted>
                      <Body className="font-semibold text-ink">{`${c.averageProgress}%`}</Body>
                    </View>
                    <ProgressBar value={c.averageProgress} color={tone.fg} track={tone.bg} />
                  </View>
                ) : null}
              </Card>

              <View className="flex-row gap-3">
                {(
                  [
                    ["Students", c.counts.students],
                    ["Lessons", lessons],
                    ["Assignments", c.counts.assignments],
                    ["Classes", c.counts.liveClasses],
                  ] as const
                ).map(([label, value]) => (
                  <Card key={label} className="flex-1 items-center p-3">
                    <Text className="font-bold text-[18px] text-ink">{value}</Text>
                    <Muted>{label}</Muted>
                  </Card>
                ))}
              </View>

              <SectionHeader title="Teachers" />
              <Card className="gap-3">
                {c.teachers.length === 0 ? (
                  <Muted>No teacher assigned yet. Assign one on the web app.</Muted>
                ) : (
                  c.teachers.map((t) => (
                    <View key={t.id} className="flex-row items-center gap-3">
                      <Avatar name={t.fullName} url={t.avatarUrl} size={36} />
                      <Body className="flex-1 font-medium text-ink">{t.fullName}</Body>
                      {t.isPrimary ? <Badge label="Primary" fg={tones.primary.fg} bg={tones.primary.bg} /> : null}
                    </View>
                  ))
                )}
              </Card>

              <View className="gap-3">
                {c.status === "PUBLISHED" ? (
                  <Button variant="secondary" onPress={() => publish.mutate(false)} loading={publish.isPending}>
                    Unpublish
                  </Button>
                ) : (
                  <Button onPress={() => publish.mutate(true)} loading={publish.isPending}>
                    Publish course
                  </Button>
                )}
                {c.status !== "ARCHIVED" ? (
                  <Button
                    variant="danger"
                    loading={archive.isPending}
                    onPress={() =>
                      Alert.alert("Archive this course?", "Students keep their records, but the course is hidden from new enrollments.", [
                        { text: "Cancel", style: "cancel" },
                        { text: "Archive", style: "destructive", onPress: () => archive.mutate() },
                      ])
                    }
                  >
                    Archive
                  </Button>
                ) : null}
              </View>
              <Muted className="text-center">{`Times shown in ${me.timezone}. Course content is edited on the web app.`}</Muted>
            </View>
          );
        }}
      </QueryView>
    </Screen>
  );
}
