import { View } from "react-native";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { BookOpen } from "lucide-react-native";
import { colors } from "@learnova/design-tokens";
import { CourseIcon } from "@/components/icons";
import { QueryView, Screen } from "@/components/screen";
import { Body, Empty, Heading, IconTile, Muted, ProgressBar, Row } from "@/components/ui";
import { api } from "@/lib/api";
import { toneOf } from "@/lib/format";

/** The courses this teacher is assigned to. The API returns no others. */
export default function TeacherCourses() {
  const courses = useQuery({ queryKey: ["courses", "teacher-list"], queryFn: () => api.courses.list({ pageSize: 100 }) });

  return (
    <Screen title="My courses" back onRefresh={() => void courses.refetch()} refreshing={courses.isRefetching}>
      <QueryView query={courses}>
        {({ data }) =>
          data.length === 0 ? (
            <Empty title="No courses assigned" message="Courses an administrator assigns to you appear here." icon={<BookOpen color={colors.mutedLight} size={28} />} />
          ) : (
            <View className="gap-3">
              {data.map((c) => {
                const tone = toneOf(c.color);
                return (
                  <Row key={c.id} onPress={() => router.push(`/teacher/courses/${c.id}`)} accessibilityLabel={`${c.title}, ${c.studentCount} students`}>
                    <IconTile bg={tone.bg}>
                      <CourseIcon icon={c.icon} color={tone.fg} size={22} />
                    </IconTile>
                    <View className="flex-1 gap-1">
                      <Heading className="text-[15px]">{c.title}</Heading>
                      <Muted>{`${c.code} · ${c.studentCount} students${c.moduleCount != null ? ` · ${c.moduleCount} modules` : ""}`}</Muted>
                      {c.averageProgress != null ? (
                        <View className="flex-row items-center gap-2">
                          <View className="flex-1">
                            <ProgressBar value={c.averageProgress} color={tone.fg} />
                          </View>
                          <Body className="text-[12px]">{`${Math.round(c.averageProgress)}% avg`}</Body>
                        </View>
                      ) : null}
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
