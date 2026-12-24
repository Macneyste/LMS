import { useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { router } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react-native";
import { colors } from "@learnova/design-tokens";
import { QueryView, Screen } from "@/components/screen";
import { Avatar, Banner, Body, Button, Card, Heading, Input, Muted } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";

interface Pick {
  id: string;
  label: string;
}

function Choice({ selected, onPress, label, hint, avatar }: { selected: boolean; onPress: () => void; label: string; hint?: string; avatar?: boolean }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected }} accessibilityLabel={label} onPress={onPress}>
      <View className={`flex-row items-center gap-3 rounded-control border px-3 py-2.5 ${selected ? "border-primary bg-primary-50" : "border-line bg-card"}`}>
        {avatar ? <Avatar name={label} size={32} /> : null}
        <View className="flex-1">
          <Body className="font-medium text-ink">{label}</Body>
          {hint ? <Muted>{hint}</Muted> : null}
        </View>
        {selected ? <CheckCircle2 color={colors.primary} size={18} /> : null}
      </View>
    </Pressable>
  );
}

/** Enroll one student in one course. Only administrators reach this screen, and the API checks it again. */
export default function NewEnrollment() {
  const qc = useQueryClient();
  const [studentSearch, setStudentSearch] = useState("");
  const [courseSearch, setCourseSearch] = useState("");
  const [student, setStudent] = useState<Pick | null>(null);
  const [course, setCourse] = useState<Pick | null>(null);
  const students = useQuery({ queryKey: ["students", "pick", studentSearch.trim()], queryFn: () => api.students.list({ search: studentSearch.trim() || undefined, status: "ACTIVE", pageSize: 20 }) });
  const courses = useQuery({ queryKey: ["courses", "pick", courseSearch.trim()], queryFn: () => api.courses.list({ search: courseSearch.trim() || undefined, pageSize: 20 }) });

  const enroll = useMutation({
    mutationFn: () => api.enrollments.create({ studentId: student!.id, courseId: course!.id }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["enrollments"] });
      void qc.invalidateQueries({ queryKey: ["dashboard"] });
      Alert.alert("Student enrolled", `${student!.label} can now open ${course!.label}.`);
      router.back();
    },
  });

  return (
    <Screen title="Enroll a student" back>
      <View className="gap-4">
        <Banner state={enroll.isError ? { ok: false, message: errorMessage(enroll.error) } : null} />
        <Card className="gap-3">
          <Heading className="text-[15px]">Student</Heading>
          <Input label="Search students" value={studentSearch} onChangeText={setStudentSearch} placeholder="Name, email or student ID" autoCapitalize="none" />
          <QueryView query={students}>
            {({ data }) => (
              <View className="gap-2">
                {data.length === 0 ? <Muted>No active students match.</Muted> : null}
                {data.map((s) => (
                  <Choice key={s.id} avatar selected={student?.id === s.id} label={s.fullName} hint={[s.identifier, s.email].filter(Boolean).join(" · ")} onPress={() => setStudent({ id: s.id, label: s.fullName })} />
                ))}
              </View>
            )}
          </QueryView>
        </Card>
        <Card className="gap-3">
          <Heading className="text-[15px]">Course</Heading>
          <Input label="Search courses" value={courseSearch} onChangeText={setCourseSearch} placeholder="Title or code" autoCapitalize="none" />
          <QueryView query={courses}>
            {({ data }) => (
              <View className="gap-2">
                {data.length === 0 ? <Muted>No courses match.</Muted> : null}
                {data.map((c) => (
                  <Choice key={c.id} selected={course?.id === c.id} label={c.title} hint={`${c.code} · ${c.studentCount} students · ${c.status.toLowerCase()}`} onPress={() => setCourse({ id: c.id, label: c.title })} />
                ))}
              </View>
            )}
          </QueryView>
        </Card>
        <Button onPress={() => enroll.mutate()} disabled={!student || !course} loading={enroll.isPending}>
          {student && course ? `Enroll ${student.label}` : "Choose a student and a course"}
        </Button>
      </View>
    </Screen>
  );
}
