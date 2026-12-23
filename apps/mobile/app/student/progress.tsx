import { Text, View } from "react-native";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Flame } from "lucide-react-native";
import { colors, tones } from "@learnova/design-tokens";
import { BarChart } from "@/components/bar-chart";
import { CourseIcon } from "@/components/icons";
import { Ring } from "@/components/ring";
import { QueryView, Screen } from "@/components/screen";
import { Body, Card, Empty, Heading, IconTile, Muted, ProgressBar, Row, SectionHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { toneOf } from "@/lib/format";

export default function ProgressScreen() {
  const overview = useQuery({ queryKey: ["progress", "overview"], queryFn: () => api.progress.overview() });
  const performance = useQuery({ queryKey: ["progress", "performance", 6], queryFn: () => api.progress.performance({ months: 6 }) });
  const courses = useQuery({ queryKey: ["progress", "courses"], queryFn: () => api.progress.courses() });

  return (
    <Screen title="Progress" back onRefresh={() => void Promise.all([overview.refetch(), performance.refetch(), courses.refetch()])} refreshing={overview.isRefetching}>
      <QueryView query={overview}>
        {(o) => (
          <>
            <Card className="flex-row items-center gap-5">
              <Ring value={o.progress.overall} size={120} label="Overall progress">
                <Text className="font-extrabold text-[24px] text-ink">{`${o.progress.overall}%`}</Text>
                <Muted>Overall</Muted>
              </Ring>
              <View className="flex-1 gap-2.5">
                {(
                  [
                    ["Completed", o.progress.completed, colors.primary],
                    ["In progress", o.progress.inProgress, colors.info],
                    ["Not started", o.progress.notStarted, colors.lineStrong],
                  ] as const
                ).map(([label, value, color]) => (
                  <View key={label} className="flex-row items-center gap-2">
                    <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
                    <Body className="flex-1">{label}</Body>
                    <Body className="font-semibold text-ink">{`${value}%`}</Body>
                  </View>
                ))}
                <Muted>{`${o.progress.completedLessons} of ${o.progress.totalLessons} lessons done`}</Muted>
              </View>
            </Card>

            <View className="mt-3 flex-row gap-3">
              <Card className="flex-1 flex-row items-center gap-3">
                <IconTile bg={tones.danger.bg}>
                  <Flame color={tones.danger.fg} size={22} />
                </IconTile>
                <View>
                  <Text className="font-bold text-[18px] text-ink">{`${o.streak.currentStreak} days`}</Text>
                  <Muted>{`Streak · best ${o.streak.longestStreak}`}</Muted>
                </View>
              </Card>
              <Card className="flex-1 justify-center">
                <Text className="font-bold text-[18px] text-ink">{o.gpa.gpa == null ? "—" : o.gpa.gpa.toFixed(1)}</Text>
                <Muted>{`GPA · ${o.gpa.label}`}</Muted>
              </Card>
            </View>
          </>
        )}
      </QueryView>

      <SectionHeader title="Performance" />
      <Card>
        <QueryView query={performance}>
          {(p) => (p.series.every((s) => s.score == null) ? <Muted className="py-6 text-center">No graded work in the last 6 months.</Muted> : <BarChart data={p.series.map((s) => ({ label: s.label, value: s.score }))} suffix="%" />)}
        </QueryView>
      </Card>

      <SectionHeader title="Courses" />
      <QueryView query={courses}>
        {(list) =>
          list.length === 0 ? (
            <Empty title="No courses yet" />
          ) : (
            <View className="gap-3">
              {list.map((c) => {
                const tone = toneOf(c.color);
                return (
                  <Row key={c.courseId} onPress={() => router.push(`/student/courses/${c.courseId}`)} accessibilityLabel={`${c.title}, ${c.progress}%`}>
                    <IconTile bg={tone.bg}>
                      <CourseIcon icon={c.icon} color={tone.fg} />
                    </IconTile>
                    <View className="flex-1 gap-1.5">
                      <View className="flex-row justify-between gap-2">
                        <Heading className="flex-1 text-[14px]">{c.title}</Heading>
                        <Body className="font-semibold text-ink">{`${c.progress}%`}</Body>
                      </View>
                      <ProgressBar value={c.progress} color={tone.fg} track={tone.bg} />
                      <Muted>{`${c.completedLessons}/${c.totalLessons} lessons`}</Muted>
                    </View>
                  </Row>
                );
              })}
            </View>
          )
        }
      </QueryView>
    </Screen>
  );
}
