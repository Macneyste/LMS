import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Video } from "lucide-react-native";
import { colors, tones } from "@learnova/design-tokens";
import { QueryView, Screen } from "@/components/screen";
import { Badge, Empty, Heading, Muted, Row, Segments } from "@/components/ui";
import { api } from "@/lib/api";
import { formatShortDate, formatTime, humanize, toneOf } from "@/lib/format";
import { useMe } from "@/lib/session";

type Scope = "today" | "upcoming" | "past";

/** Live classes in the teacher's own courses. Tap one to take attendance. */
export default function TeacherClasses() {
  const me = useMe();
  const [scope, setScope] = useState<Scope>("today");
  const list = useQuery({ queryKey: ["live-classes", scope], queryFn: () => api.liveClasses.list({ scope, pageSize: 50 }) });

  return (
    <Screen title="Classes" onRefresh={() => void list.refetch()} refreshing={list.isRefetching}>
      <Segments
        value={scope}
        onChange={setScope}
        options={[
          { value: "today", label: "Today" },
          { value: "upcoming", label: "Upcoming" },
          { value: "past", label: "Past" },
        ]}
      />
      <View className="mt-4">
        <QueryView query={list}>
          {({ data }) =>
            data.length === 0 ? (
              <Empty title="No classes" icon={<Video color={colors.mutedLight} size={28} />} />
            ) : (
              <View className="gap-3">
                {data.map((c) => {
                  const tone = toneOf(c.course.color);
                  const recorded = c.attendanceCount > 0;
                  return (
                    <Row key={c.id} onPress={() => router.push(`/teacher/classes/${c.id}`)} accessibilityLabel={`${c.title}, ${recorded ? "attendance taken" : "take attendance"}`}>
                      <View className="h-12 w-1 rounded-full" style={{ backgroundColor: tone.fg }} />
                      <View className="flex-1">
                        <Heading className="text-[14px]">{c.title}</Heading>
                        <Muted>{`${c.course.code} · ${formatShortDate(c.startTime, me.timezone)}, ${formatTime(c.startTime, me.timezone)}`}</Muted>
                      </View>
                      {c.status === "LIVE" ? (
                        <Badge label="Live" fg={tones.danger.fg} bg={tones.danger.bg} />
                      ) : recorded ? (
                        <Badge label={`${c.attendanceCount} marked`} fg={tones.success.fg} bg={tones.success.bg} />
                      ) : (
                        <Badge label={humanize(c.status)} fg={tones.info.fg} bg={tones.info.bg} />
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
