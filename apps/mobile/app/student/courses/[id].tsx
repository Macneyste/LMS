import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Circle, PlayCircle } from "lucide-react-native";
import { colors } from "@learnova/design-tokens";
import { CourseIcon } from "@/components/icons";
import { QueryView, Screen } from "@/components/screen";
import { Body, Card, Heading, IconTile, Muted, ProgressBar, Row, SectionHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { toneOf } from "@/lib/format";

export default function StudentCourse() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const course = useQuery({ queryKey: ["courses", id], queryFn: () => api.courses.get(id) });
  return (
    <Screen title="Course" back onRefresh={() => void course.refetch()} refreshing={course.isRefetching}>
      <QueryView query={course}>
        {(c) => {
          const tone = toneOf(c.color);
          const pct = c.progress?.progressPercentage ?? 0;
          return (
            <>
              <Card className="gap-3">
                <View className="flex-row items-center gap-3">
                  <IconTile bg={tone.bg} size={52}>
                    <CourseIcon icon={c.icon} color={tone.fg} size={24} />
                  </IconTile>
                  <View className="flex-1">
                    <Heading className="text-[17px]">{c.title}</Heading>
                    <Muted>{`${c.code}${c.teacherName ? ` · ${c.teacherName}` : ""}`}</Muted>
                  </View>
                </View>
                {c.description ? <Body>{c.description}</Body> : null}
                <View className="gap-1.5">
                  <View className="flex-row justify-between">
                    <Muted>{`${c.progress?.completedLessons ?? 0} of ${c.progress?.totalLessons ?? 0} lessons`}</Muted>
                    <Body className="font-semibold text-ink">{`${pct}%`}</Body>
                  </View>
                  <ProgressBar value={pct} color={tone.fg} track={tone.bg} height={8} />
                </View>
              </Card>

              {c.modules.map((m) => (
                <View key={m.id}>
                  <SectionHeader title={m.title} />
                  <View className="gap-2">
                    {m.lessons.map((l) => {
                      const done = l.progress?.completed;
                      return (
                        <Row key={l.id} onPress={() => router.push(`/student/lessons/${l.id}`)} accessibilityLabel={`${l.title}${done ? ", completed" : ""}`}>
                          {done ? <CheckCircle2 color={colors.success600} size={22} /> : l.progress ? <PlayCircle color={colors.primary} size={22} /> : <Circle color={colors.lineStrong} size={22} />}
                          <View className="flex-1">
                            <Body className="font-medium text-ink">{l.title}</Body>
                            <Muted>{l.duration ? `${Math.max(1, Math.round(l.duration / 60))} min` : "Reading"}</Muted>
                          </View>
                        </Row>
                      );
                    })}
                  </View>
                </View>
              ))}
            </>
          );
        }}
      </QueryView>
    </Screen>
  );
}
