import { Text, View } from "react-native";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { GPA_SCALE_MAX } from "@learnova/constants";
import { colors, tones } from "@learnova/design-tokens";
import { CourseIcon } from "@/components/icons";
import { Ring } from "@/components/ring";
import { QueryView, Screen } from "@/components/screen";
import { Badge, Body, Card, Empty, Heading, IconTile, Muted, Row, SectionHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { formatDate, toneOf } from "@/lib/format";
import { useMe } from "@/lib/session";

/** Published grades only; students can view but never change them. */
export default function GradesScreen() {
  const me = useMe();
  const gpa = useQuery({ queryKey: ["grades", "gpa"], queryFn: () => api.grades.gpa() });
  const recent = useQuery({ queryKey: ["grades", "recent"], queryFn: () => api.grades.list({ pageSize: 20 }) });

  return (
    <Screen title="Grades" back onRefresh={() => void Promise.all([gpa.refetch(), recent.refetch()])} refreshing={gpa.isRefetching}>
      <QueryView query={gpa}>
        {(g) => (
          <>
            <Card className="flex-row items-center gap-5">
              <Ring value={g.gpa == null ? 0 : (g.gpa / g.scale) * 100} size={116} color={colors.warning} track={colors.warningLight} label="Grade point average">
                <Text className="font-extrabold text-[26px] text-ink">{g.gpa == null ? "—" : g.gpa.toFixed(1)}</Text>
                <Muted>{`of ${g.scale || GPA_SCALE_MAX}`}</Muted>
              </Ring>
              <View className="flex-1 gap-1">
                <Muted>Cumulative GPA</Muted>
                <Heading className="text-[18px]">{g.label}</Heading>
                <Muted>Weighted by course credits.</Muted>
              </View>
            </Card>

            <SectionHeader title="By course" />
            {g.courses.length === 0 ? (
              <Empty title="No grades yet" message="Grades appear here once your teachers publish them." />
            ) : (
              <View className="gap-3">
                {g.courses.map((c) => {
                  const tone = toneOf(c.color);
                  return (
                    <Card key={c.courseId} className="flex-row items-center gap-3">
                      <IconTile bg={tone.bg}>
                        <CourseIcon icon={c.icon} color={tone.fg} />
                      </IconTile>
                      <View className="flex-1">
                        <Heading className="text-[14px]">{c.title}</Heading>
                        <Muted>{`${c.code} · ${c.credits} credits · ${c.gradedCount} graded`}</Muted>
                      </View>
                      <View className="items-end">
                        <Text className="font-bold text-[18px] text-ink">{c.gradeLetter ?? "—"}</Text>
                        <Muted>{c.averagePercentage == null ? "" : `${Math.round(c.averagePercentage)}%`}</Muted>
                      </View>
                    </Card>
                  );
                })}
              </View>
            )}
          </>
        )}
      </QueryView>

      <SectionHeader title="Recent grades" />
      <QueryView query={recent}>
        {({ data }) =>
          data.length === 0 ? (
            <Empty title="No published grades yet" />
          ) : (
            <View className="gap-2">
              {data.map((r) => (
                <Row key={r.id} className="p-3.5" onPress={() => router.push(`/student/assignments/${r.assignment.id}`)} accessibilityLabel={`${r.assignment.title}, ${r.marks} of ${r.assignment.maximumMarks}`}>
                  <View className="flex-1">
                    <Body className="font-medium text-ink">{r.assignment.title}</Body>
                    <Muted>{`${r.course.code} · ${formatDate(r.gradedAt, me.timezone)}`}</Muted>
                  </View>
                  <Badge label={`${r.marks}/${r.assignment.maximumMarks} · ${r.gradeLetter}`} fg={tones.success.fg} bg={tones.success.bg} />
                </Row>
              ))}
            </View>
          )
        }
      </QueryView>
    </Screen>
  );
}
