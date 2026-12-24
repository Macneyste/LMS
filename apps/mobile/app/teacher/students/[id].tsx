import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { CalendarCheck, Flame, GraduationCap, MessageSquare, TrendingUp } from "lucide-react-native";
import type { AttendanceSummary, GpaSummary, OverallProgress, Streak } from "@learnova/shared-types";
import { colors, tones } from "@learnova/design-tokens";
import { CourseIcon } from "@/components/icons";
import { QueryView, Screen } from "@/components/screen";
import { Avatar, Body, Button, Card, Empty, Heading, IconTile, Muted, ProgressBar, SectionHeader, StatTile } from "@/components/ui";
import { api } from "@/lib/api";
import { toneOf } from "@/lib/format";

interface StudentRecord {
  id: string;
  fullName: string;
  email: string;
  avatarUrl: string | null;
  identifier?: string | null;
  summary: { progress: OverallProgress; gpa: number | null; gpaLabel: string; attendance: AttendanceSummary; streak: Streak };
}

interface StudentCourse {
  enrollmentId: string;
  status: string;
  course: { id: string; title: string; code: string; color: string; icon: string };
  progress: number;
  completedLessons: number;
  totalLessons: number;
}

/** A student's record, limited by the API to the courses this teacher teaches. */
export default function TeacherStudent() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const record = useQuery({ queryKey: ["students", id], queryFn: () => api.students.get(id) as Promise<unknown> as Promise<StudentRecord> });
  const courses = useQuery({ queryKey: ["students", id, "courses"], queryFn: () => api.students.courses(id) as Promise<unknown> as Promise<StudentCourse[]> });
  const grades = useQuery({ queryKey: ["grades", "student", id], queryFn: () => api.students.grades(id) as Promise<GpaSummary> });
  const openChat = async () => {
    const { id: conversationId } = await api.messages.open({ participantId: id });
    router.push(`/teacher/messages/${conversationId}`);
  };

  return (
    <Screen title="Student" back onRefresh={() => void Promise.all([record.refetch(), courses.refetch(), grades.refetch()])} refreshing={record.isRefetching}>
      <QueryView query={record}>
        {(s) => (
          <View className="gap-4">
            <Card className="flex-row items-center gap-3">
              <Avatar name={s.fullName} url={s.avatarUrl} size={52} />
              <View className="flex-1">
                <Heading className="text-[17px]">{s.fullName}</Heading>
                <Muted>{[s.identifier, s.email].filter(Boolean).join(" · ")}</Muted>
              </View>
            </Card>
            <View className="gap-3">
              <View className="flex-row gap-3">
                <StatTile label="Progress" value={`${Math.round(s.summary.progress.overall)}%`} hint={`${s.summary.progress.completedLessons}/${s.summary.progress.totalLessons} lessons`} bg={tones.primary.bg} icon={<TrendingUp color={tones.primary.fg} size={20} />} />
                <StatTile label="GPA" value={s.summary.gpa == null ? "—" : s.summary.gpa.toFixed(1)} hint={s.summary.gpaLabel} bg={tones.warning.bg} icon={<GraduationCap color={tones.warning.fg} size={20} />} />
              </View>
              <View className="flex-row gap-3">
                <StatTile label="Attendance" value={s.summary.attendance.rate == null ? "—" : `${Math.round(s.summary.attendance.rate)}%`} hint={`${s.summary.attendance.attended}/${s.summary.attendance.total} classes`} bg={tones.success.bg} icon={<CalendarCheck color={tones.success.fg} size={20} />} />
                <StatTile label="Streak" value={`${s.summary.streak.currentStreak} days`} hint={`Best ${s.summary.streak.longestStreak}`} bg={tones.danger.bg} icon={<Flame color={tones.danger.fg} size={20} />} />
              </View>
            </View>
            <Button variant="secondary" icon={<MessageSquare color={colors.ink} size={18} />} onPress={() => void openChat()}>
              Message student
            </Button>

            <SectionHeader title="Courses" />
            <QueryView query={courses}>
              {(rows) =>
                rows.length === 0 ? (
                  <Empty title="Not in your courses" />
                ) : (
                  <View className="gap-3">
                    {rows.map((c) => {
                      const tone = toneOf(c.course.color);
                      const grade = grades.data?.courses.find((g) => g.courseId === c.course.id);
                      return (
                        <Card key={c.enrollmentId} className="flex-row items-center gap-3">
                          <IconTile bg={tone.bg}>
                            <CourseIcon icon={c.course.icon} color={tone.fg} size={20} />
                          </IconTile>
                          <View className="flex-1 gap-1">
                            <Body className="font-semibold text-ink">{c.course.title}</Body>
                            <ProgressBar value={c.progress} color={tone.fg} />
                            <Muted>
                              {[`${Math.round(c.progress)}% · ${c.completedLessons}/${c.totalLessons} lessons`, grade?.averagePercentage != null ? `${grade.averagePercentage}% average` : "No published grades", c.status !== "ACTIVE" ? c.status.toLowerCase() : null]
                                .filter(Boolean)
                                .join(" · ")}
                            </Muted>
                          </View>
                        </Card>
                      );
                    })}
                  </View>
                )
              }
            </QueryView>
          </View>
        )}
      </QueryView>
    </Screen>
  );
}
