import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { ClipboardList } from "lucide-react-native";
import { colors, tones } from "@learnova/design-tokens";
import { CourseIcon } from "@/components/icons";
import { QueryView, Screen } from "@/components/screen";
import { Badge, Empty, Heading, IconTile, Muted, ProgressBar, Row, Segments } from "@/components/ui";
import { api } from "@/lib/api";
import { dueLabel, humanize, priorityTone, toneOf } from "@/lib/format";
import { useMe } from "@/lib/session";

type Tab = "pending" | "submitted" | "graded";

export default function StudentAssignments() {
  const me = useMe();
  const [tab, setTab] = useState<Tab>("pending");
  const list = useQuery({ queryKey: ["assignments", "student", tab], queryFn: () => api.assignments.list({ tab, pageSize: 50, order: tab === "pending" ? "asc" : "desc" }) });

  return (
    <Screen title="Assignments" onRefresh={() => void list.refetch()} refreshing={list.isRefetching}>
      <Segments
        value={tab}
        onChange={setTab}
        options={[
          { value: "pending", label: "To do" },
          { value: "submitted", label: "Submitted" },
          { value: "graded", label: "Graded" },
        ]}
      />
      <View className="mt-4">
        <QueryView query={list}>
          {({ data }) =>
            data.length === 0 ? (
              <Empty title={tab === "pending" ? "Nothing to do" : tab === "submitted" ? "Nothing awaiting a grade" : "No graded work yet"} icon={<ClipboardList color={colors.mutedLight} size={28} />} />
            ) : (
              <View className="gap-3">
                {data.map((a) => {
                  const tone = toneOf(a.course.color);
                  const p = priorityTone[a.priority] ?? priorityTone.MEDIUM;
                  const grade = a.submission?.grade;
                  return (
                    <Row key={a.id} onPress={() => router.push(`/student/assignments/${a.id}`)} accessibilityLabel={a.title}>
                      <IconTile bg={tone.bg}>
                        <CourseIcon icon={a.course.icon} color={tone.fg} />
                      </IconTile>
                      <View className="flex-1 gap-1">
                        <Heading className="text-[14px]">{a.title}</Heading>
                        <Muted>{`${a.course.title} · ${tab === "pending" ? dueLabel(a.dueDate, me.timezone) : humanize(a.submission?.status)}`}</Muted>
                        {tab === "pending" ? <ProgressBar value={a.submission?.progressPercentage ?? 0} color={p.fg} track={p.bg} /> : null}
                      </View>
                      {grade ? (
                        <Badge label={`${grade.marks}/${a.maximumMarks}`} fg={tones.success.fg} bg={tones.success.bg} />
                      ) : a.overdue && tab === "pending" ? (
                        <Badge label="Overdue" fg={tones.danger.fg} bg={tones.danger.bg} />
                      ) : (
                        <Badge label={p.label} fg={p.fg} bg={p.bg} />
                      )}
                    </Row>
                  );
                })}
              </View>
            )
          }
        </QueryView>
      </View>
    </Screen>
  );
}
