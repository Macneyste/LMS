import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { ClipboardList } from "lucide-react-native";
import { colors, tones } from "@learnova/design-tokens";
import { QueryView, Screen } from "@/components/screen";
import { Avatar, Badge, Empty, Heading, Muted, ProgressBar, Row, Segments } from "@/components/ui";
import { api } from "@/lib/api";
import { dueLabel, formatShortDate, toneOf } from "@/lib/format";
import { useMe } from "@/lib/session";

type Tab = "review" | "published" | "drafts";

export default function TeacherAssignments() {
  const me = useMe();
  const [tab, setTab] = useState<Tab>("review");
  const review = useQuery({ queryKey: ["submissions", "review"], queryFn: () => api.submissions.list({ pageSize: 50 }) });
  const list = useQuery({
    queryKey: ["assignments", "teacher", tab],
    enabled: tab !== "review",
    queryFn: () => api.assignments.list({ status: tab === "drafts" ? "DRAFT" : "PUBLISHED", pageSize: 50 }),
  });

  return (
    <Screen title="Assignments" onRefresh={() => void (tab === "review" ? review.refetch() : list.refetch())} refreshing={review.isRefetching || list.isRefetching}>
      <Segments
        value={tab}
        onChange={setTab}
        options={[
          { value: "review", label: "To grade", count: review.data?.meta.total },
          { value: "published", label: "Published" },
          { value: "drafts", label: "Drafts" },
        ]}
      />
      <View className="mt-4">
        {tab === "review" ? (
          <QueryView query={review}>
            {({ data }) =>
              data.length === 0 ? (
                <Empty title="Nothing to grade" message="Submitted work from your courses appears here." icon={<ClipboardList color={colors.mutedLight} size={28} />} />
              ) : (
                <View className="gap-3">
                  {data.map((s) => (
                    <Row key={s.id} onPress={() => router.push(`/teacher/submissions/${s.id}`)} accessibilityLabel={`Grade ${s.student.fullName}, ${s.assignment.title}`}>
                      <Avatar name={s.student.fullName} url={s.student.avatarUrl} />
                      <View className="flex-1">
                        <Heading className="text-[14px]">{s.student.fullName}</Heading>
                        <Muted numberOfLines={1}>{`${s.assignment.title} · ${s.course.code}`}</Muted>
                      </View>
                      {s.isLate ? <Badge label="Late" fg={tones.danger.fg} bg={tones.danger.bg} /> : s.submittedAt ? <Muted>{formatShortDate(s.submittedAt, me.timezone)}</Muted> : null}
                    </Row>
                  ))}
                </View>
              )
            }
          </QueryView>
        ) : (
          <QueryView query={list}>
            {({ data }) =>
              data.length === 0 ? (
                <Empty title={tab === "drafts" ? "No drafts" : "No published assignments"} />
              ) : (
                <View className="gap-3">
                  {data.map((a) => {
                    const tone = toneOf(a.course.color);
                    const stats = a.stats;
                    return (
                      <Row key={a.id} onPress={() => router.push(`/teacher/assignments/${a.id}`)} accessibilityLabel={a.title}>
                        <View className="flex-1 gap-1">
                          <Heading className="text-[14px]">{a.title}</Heading>
                          <Muted>{`${a.course.code} · ${dueLabel(a.dueDate, me.timezone)}`}</Muted>
                          {stats ? (
                            <>
                              <ProgressBar value={stats.students ? (stats.submitted / stats.students) * 100 : 0} color={tone.fg} track={tone.bg} />
                              <Muted>{`${stats.submitted}/${stats.students} submitted · ${stats.graded} graded`}</Muted>
                            </>
                          ) : null}
                        </View>
                      </Row>
                    );
                  })}
                </View>
              )
            }
          </QueryView>
        )}
      </View>
    </Screen>
  );
}
