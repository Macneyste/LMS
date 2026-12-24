import { useState } from "react";
import { Alert, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useQuery } from "@tanstack/react-query";
import { FileText, Link2, PlayCircle, Users } from "lucide-react-native";
import type { CourseDetail } from "@learnova/shared-types";
import { colors, tones } from "@learnova/design-tokens";
import { CourseIcon } from "@/components/icons";
import { QueryView, Screen } from "@/components/screen";
import { Avatar, Badge, Body, Card, Empty, Heading, IconTile, Muted, ProgressBar, Row, Segments, StatTile } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { toneOf } from "@/lib/format";

type Tab = "materials" | "students" | "resources";

interface CourseStudent {
  enrollmentId: string;
  status: string;
  student: { id: string; fullName: string; avatarUrl: string | null; studentNumber: string | null };
  progress: number;
  completedLessons: number;
  totalLessons: number;
  attendanceRate: number | null;
  averageGrade: number | null;
}

/** One assigned course: its materials, enrolled students with their progress, and resources. */
export default function TeacherCourse() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const course = useQuery({ queryKey: ["courses", id], queryFn: () => api.courses.get(id) });
  const [tab, setTab] = useState<Tab>("materials");

  return (
    <Screen title="Course" back onRefresh={() => void course.refetch()} refreshing={course.isRefetching}>
      <QueryView query={course}>
        {(c) => {
          const tone = toneOf(c.color);
          return (
            <View className="gap-4">
              <Card className="flex-row items-center gap-3">
                <IconTile bg={tone.bg} size={52}>
                  <CourseIcon icon={c.icon} color={tone.fg} size={24} />
                </IconTile>
                <View className="flex-1">
                  <Heading className="text-[17px]">{c.title}</Heading>
                  <Muted>{`${c.code} · ${c.credits} credits`}</Muted>
                </View>
              </Card>
              <View className="flex-row gap-3">
                <StatTile label="Students" value={String(c.counts.students)} bg={tones.primary.bg} icon={<Users color={tones.primary.fg} size={20} />} />
                <StatTile label="Assignments" value={String(c.counts.assignments)} bg={tones.warning.bg} icon={<FileText color={tones.warning.fg} size={20} />} />
              </View>
              <Segments
                value={tab}
                onChange={setTab}
                options={[
                  { value: "materials", label: "Materials", count: c.modules.length },
                  { value: "students", label: "Students", count: c.counts.students },
                  { value: "resources", label: "Resources", count: c.counts.resources },
                ]}
              />
              {tab === "materials" ? <Materials c={c} /> : tab === "students" ? <Students courseId={c.id} /> : <Resources courseId={c.id} />}
            </View>
          );
        }}
      </QueryView>
    </Screen>
  );
}

function minutes(seconds: number) {
  return seconds ? `${Math.max(1, Math.round(seconds / 60))} min` : null;
}

function Materials({ c }: { c: CourseDetail }) {
  if (c.modules.length === 0) return <Empty title="No modules yet" message="Modules and lessons you add in the web app appear here." />;
  return (
    <View className="gap-3">
      {c.modules.map((m) => (
        <Card key={m.id} className="gap-2">
          <View className="flex-row items-center gap-2">
            <Heading className="flex-1 text-[15px]">{`${m.position}. ${m.title}`}</Heading>
            {!m.published ? <Badge label="Draft" fg={tones.warning.fg} bg={tones.warning.bg} /> : null}
          </View>
          {m.lessons.length === 0 ? <Muted>No lessons yet</Muted> : null}
          {m.lessons.map((l) => (
            <View key={l.id} className="flex-row items-center gap-3 border-t border-line pt-2">
              <PlayCircle color={l.published ? colors.primary : colors.mutedLight} size={18} />
              <View className="flex-1">
                <Body className="font-medium text-ink">{l.title}</Body>
                <Muted>{[minutes(l.duration), l.isRequired ? "Required" : "Optional", l.completions != null ? `${l.completions} completed` : null].filter(Boolean).join(" · ")}</Muted>
              </View>
              {!l.published ? <Badge label="Draft" fg={tones.warning.fg} bg={tones.warning.bg} /> : null}
            </View>
          ))}
        </Card>
      ))}
      <Muted className="text-center">Add or edit lessons in the web app.</Muted>
    </View>
  );
}

function Students({ courseId }: { courseId: string }) {
  const students = useQuery({ queryKey: ["courses", courseId, "students"], queryFn: () => api.courses.students(courseId, { status: "ACTIVE" }) as Promise<unknown> as Promise<CourseStudent[]> });
  return (
    <QueryView query={students}>
      {(rows) =>
        rows.length === 0 ? (
          <Empty title="No students enrolled" />
        ) : (
          <View className="gap-3">
            {rows.map((s) => (
              <Row key={s.enrollmentId} onPress={() => router.push(`/teacher/students/${s.student.id}`)} accessibilityLabel={`${s.student.fullName}, ${Math.round(s.progress)}% complete`}>
                <Avatar name={s.student.fullName} url={s.student.avatarUrl} size={40} />
                <View className="flex-1 gap-1">
                  <Body className="font-semibold text-ink">{s.student.fullName}</Body>
                  <ProgressBar value={s.progress} />
                  <Muted>
                    {[`${s.completedLessons}/${s.totalLessons} lessons`, s.attendanceRate != null ? `${Math.round(s.attendanceRate)}% attendance` : null, s.averageGrade != null ? `${s.averageGrade}% average` : null]
                      .filter(Boolean)
                      .join(" · ")}
                  </Muted>
                </View>
              </Row>
            ))}
          </View>
        )
      }
    </QueryView>
  );
}

function Resources({ courseId }: { courseId: string }) {
  const resources = useQuery({ queryKey: ["resources", courseId], queryFn: () => api.resources.list({ courseId, pageSize: 100 }) });
  const open = async (resourceId: string) => {
    try {
      const { url } = await api.resources.open(resourceId);
      if (url) await WebBrowser.openBrowserAsync(url);
    } catch (e) {
      Alert.alert("Resource not available", errorMessage(e));
    }
  };
  return (
    <QueryView query={resources}>
      {({ data }) =>
        data.length === 0 ? (
          <Empty title="No resources yet" message="Files and links shared with this course appear here." />
        ) : (
          <View className="gap-3">
            {data.map((r) => (
              <Row key={r.id} onPress={() => void open(r.id)} accessibilityLabel={`Open ${r.title}`}>
                {r.file ? <FileText color={colors.primary} size={20} /> : <Link2 color={colors.primary} size={20} />}
                <View className="flex-1">
                  <Body className="font-medium text-ink">{r.title}</Body>
                  <Muted>{`${r.type.toLowerCase()} · ${r.downloadCount} opens`}</Muted>
                </View>
              </Row>
            ))}
          </View>
        )
      }
    </QueryView>
  );
}
