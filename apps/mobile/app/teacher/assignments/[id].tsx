import { Alert, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { tones } from "@learnova/design-tokens";
import { QueryView, Screen } from "@/components/screen";
import { Avatar, Badge, Body, Button, Card, Empty, Heading, Muted, Row, SectionHeader } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { dueLabel, formatDate, formatTime, humanize } from "@/lib/format";
import { useMe } from "@/lib/session";

const stateTone: Record<string, { fg: string; bg: string }> = {
  SUBMITTED: tones.info,
  GRADED: tones.success,
  RETURNED: tones.warning,
  DRAFT: tones.primary,
  MISSING: tones.danger,
  NOT_SUBMITTED: { fg: "#858598", bg: "#f8f8ff" },
};

export default function TeacherAssignmentDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  const qc = useQueryClient();
  const assignment = useQuery({ queryKey: ["assignments", id], queryFn: () => api.assignments.get(id) });
  const rows = useQuery({ queryKey: ["assignments", id, "submissions"], queryFn: () => api.assignments.submissions(id, { pageSize: 100 }) });
  const unpublished = (rows.data?.data ?? []).filter((r) => r.grade && !r.grade.publishedAt).length;

  const publish = useMutation({
    mutationFn: () => api.assignments.publishGrades(id),
    onSuccess: (r) => {
      Alert.alert("Grades published", `${r.published} students can now see their grade.`);
      for (const key of ["assignments", "grades", "submissions"]) void qc.invalidateQueries({ queryKey: [key] });
    },
    onError: (e) => Alert.alert("Grades not published", errorMessage(e)),
  });

  return (
    <Screen title="Assignment" back onRefresh={() => void Promise.all([assignment.refetch(), rows.refetch()])} refreshing={rows.isRefetching}>
      <QueryView query={assignment}>
        {(a) => (
          <Card className="gap-1.5">
            <Badge label={humanize(a.status)} fg={tones.primary.fg} bg={tones.primary.bg} />
            <Heading className="text-[18px]">{a.title}</Heading>
            <Muted className="text-[13px]">{a.course.title}</Muted>
            <Body>{`${formatDate(a.dueDate, me.timezone)}, ${formatTime(a.dueDate, me.timezone)} · ${dueLabel(a.dueDate, me.timezone)}`}</Body>
            <Muted>{`Out of ${a.maximumMarks} marks`}</Muted>
            {a.description ? <Body className="mt-2">{a.description}</Body> : null}
          </Card>
        )}
      </QueryView>

      {unpublished > 0 ? (
        <Button className="mt-4" onPress={() => publish.mutate()} loading={publish.isPending}>
          {`Publish ${unpublished} draft grade${unpublished === 1 ? "" : "s"}`}
        </Button>
      ) : null}

      <SectionHeader title="Students" />
      <QueryView query={rows}>
        {({ data }) =>
          data.length === 0 ? (
            <Empty title="No students enrolled" />
          ) : (
            <View className="gap-2">
              {data.map((r) => {
                const tone = stateTone[r.state] ?? tones.primary;
                const label = r.grade ? `${r.grade.marks} · ${r.grade.gradeLetter}${r.grade.publishedAt ? "" : " (draft)"}` : humanize(r.state);
                return (
                  <Row
                    key={r.student.id}
                    className="p-3"
                    onPress={r.submission ? () => router.push(`/teacher/submissions/${r.submission!.id}`) : undefined}
                    accessibilityLabel={`${r.student.fullName}, ${label}`}
                  >
                    <Avatar name={r.student.fullName} url={r.student.avatarUrl} size={36} />
                    <View className="flex-1">
                      <Body className="font-medium text-ink">{r.student.fullName}</Body>
                      <Muted>{r.submission?.submittedAt ? `Submitted ${formatDate(r.submission.submittedAt, me.timezone)}${r.submission.isLate ? " · late" : ""}` : (r.student.studentNumber ?? "")}</Muted>
                    </View>
                    <Badge label={label} fg={tone.fg} bg={tone.bg} />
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
