import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { BookOpen } from "lucide-react-native";
import { COURSE_STATUS_LABELS } from "@learnova/constants";
import type { CourseStatus } from "@learnova/shared-types";
import { colors } from "@learnova/design-tokens";
import { CourseIcon } from "@/components/icons";
import { QueryView, Screen } from "@/components/screen";
import { Badge, Empty, Heading, IconTile, Muted, Row, Segments } from "@/components/ui";
import { api } from "@/lib/api";
import { toneOf } from "@/lib/format";
import { courseStatusTone } from "@/lib/status";

export default function AdminCourses() {
  const [status, setStatus] = useState<CourseStatus>("PUBLISHED");
  const list = useQuery({ queryKey: ["courses", "admin", status], queryFn: () => api.courses.list({ status, pageSize: 100 }) });

  return (
    <Screen title="Courses" onRefresh={() => void list.refetch()} refreshing={list.isRefetching}>
      <Segments
        value={status}
        onChange={setStatus}
        options={[
          { value: "PUBLISHED", label: "Published" },
          { value: "DRAFT", label: "Drafts" },
          { value: "ARCHIVED", label: "Archived" },
        ]}
      />
      <View className="mt-4">
        <QueryView query={list}>
          {({ data }) =>
            data.length === 0 ? (
              <Empty title="No courses" icon={<BookOpen color={colors.mutedLight} size={28} />} />
            ) : (
              <View className="gap-3">
                {data.map((c) => {
                  const tone = toneOf(c.color);
                  const st = courseStatusTone[c.status];
                  return (
                    <Row key={c.id} onPress={() => router.push(`/admin/courses/${c.id}`)} accessibilityLabel={c.title}>
                      <IconTile bg={tone.bg}>
                        <CourseIcon icon={c.icon} color={tone.fg} />
                      </IconTile>
                      <View className="flex-1">
                        <Heading className="text-[14px]">{c.title}</Heading>
                        <Muted numberOfLines={1}>{`${c.code} · ${c.studentCount} students${c.teacherName ? ` · ${c.teacherName}` : ""}`}</Muted>
                      </View>
                      <Badge label={COURSE_STATUS_LABELS[c.status]} fg={st.fg} bg={st.bg} />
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
