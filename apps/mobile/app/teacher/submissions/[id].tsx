import { useState } from "react";
import { Alert, Switch, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText } from "lucide-react-native";
import { colors, tones } from "@learnova/design-tokens";
import { QueryView, Screen } from "@/components/screen";
import { Avatar, Badge, Banner, Body, Button, Card, Heading, Input, Muted, Row } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { formatDate, formatTime, humanize } from "@/lib/format";
import { useMe } from "@/lib/session";

/** Grade one submission. The API checks the teacher teaches the course before saving. */
export default function GradeSubmission() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  const submission = useQuery({ queryKey: ["submissions", id], queryFn: () => api.submissions.get(id) });

  return (
    <Screen title="Grade submission" back onRefresh={() => void submission.refetch()} refreshing={submission.isRefetching}>
      <QueryView query={submission}>
        {(s) => (
          <View className="gap-4">
            <Card className="flex-row items-center gap-3">
              <Avatar name={s.student.fullName} url={s.student.avatarUrl} size={48} />
              <View className="flex-1">
                <Heading>{s.student.fullName}</Heading>
                <Muted numberOfLines={1}>{s.assignment.title}</Muted>
                <Muted>{s.submittedAt ? `Submitted ${formatDate(s.submittedAt, me.timezone)}, ${formatTime(s.submittedAt, me.timezone)}${s.isLate ? " · late" : ""}` : humanize(s.status)}</Muted>
              </View>
              <Badge label={`Attempt ${s.attemptNumber}`} fg={tones.info.fg} bg={tones.info.bg} />
            </Card>

            <Card className="gap-2">
              <Heading className="text-[15px]">Answer</Heading>
              <Body>{s.answerText || "No written answer."}</Body>
              {s.attachments?.map((f) => (
                <Row
                  key={f.id}
                  className="p-3"
                  accessibilityLabel={`Open ${f.originalName}`}
                  onPress={async () => {
                    try {
                      await WebBrowser.openBrowserAsync((await api.files.signedUrl(f.id)).url);
                    } catch (e) {
                      Alert.alert("File not available", errorMessage(e));
                    }
                  }}
                >
                  <FileText color={colors.primary} size={18} />
                  <Body numberOfLines={1} className="flex-1 font-medium text-ink">
                    {f.originalName}
                  </Body>
                </Row>
              ))}
            </Card>

            <GradeForm submissionId={s.id} max={s.assignment.maximumMarks} initial={s.grade} />
          </View>
        )}
      </QueryView>
    </Screen>
  );
}

function GradeForm({ submissionId, max, initial }: { submissionId: string; max: number; initial: { marks: number; feedback: string | null; publishedAt: string | null } | null }) {
  const qc = useQueryClient();
  const [marks, setMarks] = useState(initial ? String(initial.marks) : "");
  const [feedback, setFeedback] = useState(initial?.feedback ?? "");
  const [publish, setPublish] = useState(initial ? Boolean(initial.publishedAt) : true);
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const value = Number(marks);
  const invalid = marks.trim() === "" || Number.isNaN(value) || value < 0 || value > max;

  const refresh = () => {
    for (const key of ["submissions", "assignments", "grades", "dashboard"]) void qc.invalidateQueries({ queryKey: [key] });
  };
  const grade = useMutation({
    mutationFn: () => api.submissions.grade(submissionId, { marks: value, feedback: feedback.trim() || null, publish }),
    onSuccess: (g) => {
      refresh();
      setStatus({ ok: true, message: `${g.marks}/${max} (${g.gradeLetter}) ${publish ? "published to the student" : "saved as a draft"}.` });
    },
    onError: (e) => setStatus({ ok: false, message: errorMessage(e) }),
  });
  const giveBack = useMutation({
    mutationFn: () => api.submissions.feedback(submissionId, { feedback: feedback.trim(), returnForRevision: true }),
    onSuccess: () => {
      refresh();
      router.back();
    },
    onError: (e) => setStatus({ ok: false, message: errorMessage(e) }),
  });

  return (
    <Card className="gap-4">
      <Heading className="text-[15px]">Grade</Heading>
      <Banner state={status} />
      <Input label={`Marks (out of ${max})`} value={marks} onChangeText={setMarks} keyboardType="decimal-pad" error={marks && invalid ? `Enter a number from 0 to ${max}` : undefined} />
      <Input label="Feedback" value={feedback} onChangeText={setFeedback} multiline placeholder="What went well, and what to improve" />
      <View className="flex-row items-center justify-between gap-3">
        <View className="flex-1">
          <Body className="font-medium text-ink">Publish to student</Body>
          <Muted>Off saves a draft only you can see.</Muted>
        </View>
        <Switch value={publish} onValueChange={setPublish} trackColor={{ true: colors.primary, false: colors.lineStrong }} accessibilityLabel="Publish to student" />
      </View>
      <Button onPress={() => grade.mutate()} loading={grade.isPending} disabled={invalid}>
        {publish ? "Save & publish" : "Save draft grade"}
      </Button>
      <Button
        variant="secondary"
        disabled={!feedback.trim() || giveBack.isPending}
        onPress={() =>
          Alert.alert("Return for revision?", "The student can edit and resubmit their work.", [
            { text: "Cancel", style: "cancel" },
            { text: "Return", onPress: () => giveBack.mutate() },
          ])
        }
      >
        Return for revision
      </Button>
    </Card>
  );
}
