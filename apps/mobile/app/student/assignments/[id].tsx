import { useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, FileText, Paperclip, X } from "lucide-react-native";
import type { Assignment, FileRef } from "@learnova/shared-types";
import { colors, tones } from "@learnova/design-tokens";
import { QueryView, Screen } from "@/components/screen";
import { Badge, Banner, Body, Button, Card, Heading, Input, Muted } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { dueLabel, formatDate, formatTime, humanize, priorityTone, toneOf } from "@/lib/format";
import { useMe } from "@/lib/session";
import { pickDocuments, takePhoto, uploadFile, type PickedFile } from "@/lib/upload";

export default function StudentAssignmentDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const assignment = useQuery({ queryKey: ["assignments", id], queryFn: () => api.assignments.get(id) });
  return (
    <Screen title="Assignment" back onRefresh={() => void assignment.refetch()} refreshing={assignment.isRefetching}>
      <QueryView query={assignment}>{(a) => <Detail a={a} />}</QueryView>
    </Screen>
  );
}

async function openFile(file: FileRef) {
  try {
    const { url } = await api.files.signedUrl(file.id);
    await WebBrowser.openBrowserAsync(url);
  } catch (e) {
    Alert.alert("File not available", errorMessage(e));
  }
}

function Detail({ a }: { a: Assignment }) {
  const me = useMe();
  const tone = toneOf(a.course.color);
  const p = priorityTone[a.priority] ?? priorityTone.MEDIUM;
  const sub = a.submission;
  const grade = sub?.grade?.publishedAt ? sub.grade : null;

  return (
    <View className="gap-4">
      <Card className="gap-2">
        <View className="flex-row flex-wrap gap-2">
          <Badge label={a.course.code} fg={tone.fg} bg={tone.bg} />
          <Badge label={`${p.label} priority`} fg={p.fg} bg={p.bg} />
          {sub ? <Badge label={humanize(sub.status)} fg={tones.info.fg} bg={tones.info.bg} /> : null}
        </View>
        <Heading className="text-[18px]">{a.title}</Heading>
        <Muted className="text-[13px]">{`${a.course.title} · ${a.teacherName}`}</Muted>
        <Body className="font-medium text-ink">{`${formatDate(a.dueDate, me.timezone)}, ${formatTime(a.dueDate, me.timezone)} · ${dueLabel(a.dueDate, me.timezone)}`}</Body>
        <Muted>{`Maximum marks: ${a.maximumMarks}${a.allowLateSubmission ? " · Late submissions accepted" : ""}`}</Muted>
      </Card>

      {grade ? (
        <Card className="gap-2 border-success-light bg-success-light">
          <Heading>Your grade</Heading>
          <Text className="font-extrabold text-[28px] text-success-600">{`${grade.marks}/${a.maximumMarks} · ${grade.gradeLetter}`}</Text>
          <Muted>{`${Math.round(grade.percentage)}% · ${grade.gradePoints} grade points`}</Muted>
          {grade.feedback ? <Body>{grade.feedback}</Body> : null}
        </Card>
      ) : null}

      {sub?.status === "RETURNED" && sub.returnNote ? (
        <Card className="gap-1 border-warning-light bg-warning-light">
          <Heading className="text-[14px]">Returned for revision</Heading>
          <Body>{sub.returnNote}</Body>
        </Card>
      ) : null}

      {a.description || a.instructions ? (
        <Card className="gap-2">
          <Heading className="text-[15px]">Instructions</Heading>
          {a.description ? <Body>{a.description}</Body> : null}
          {a.instructions ? <Body>{a.instructions}</Body> : null}
        </Card>
      ) : null}

      {a.attachments?.length ? (
        <Card className="gap-2">
          <Heading className="text-[15px]">Resources</Heading>
          {a.attachments.map((f) => (
            <FileChip key={f.id} file={f} onPress={() => void openFile(f)} />
          ))}
        </Card>
      ) : null}

      {a.canSubmit ? <SubmitForm key={a.submission?.id ?? "new"} a={a} /> : sub?.submittedAt ? <Muted className="text-center">{`Submitted ${formatDate(sub.submittedAt, me.timezone)}${sub.isLate ? " (late)" : ""}`}</Muted> : null}
    </View>
  );
}

function FileChip({ file, onPress, onRemove }: { file: FileRef; onPress?: () => void; onRemove?: () => void }) {
  return (
    <View className="flex-row items-center gap-3 rounded-control border border-line bg-background px-3 py-2.5">
      <FileText color={colors.primary} size={18} />
      <Pressable accessibilityRole="link" className="flex-1" onPress={onPress} disabled={!onPress}>
        <Body numberOfLines={1} className="font-medium text-ink">
          {file.originalName}
        </Body>
      </Pressable>
      {onRemove ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${file.originalName}`} onPress={onRemove} hitSlop={8}>
          <X color={colors.muted} size={18} />
        </Pressable>
      ) : null}
    </View>
  );
}

function SubmitForm({ a }: { a: Assignment }) {
  const qc = useQueryClient();
  const [answer, setAnswer] = useState(a.submission?.answerText ?? "");
  const [files, setFiles] = useState<FileRef[]>(a.submission?.attachments ?? []);
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);

  const attach = async (source: "files" | "camera") => {
    setStatus(null);
    let picked: PickedFile[];
    try {
      picked = source === "camera" ? [await takePhoto()].filter((f): f is PickedFile => f !== null) : await pickDocuments(true);
    } catch (e) {
      setStatus({ ok: false, message: errorMessage(e) });
      return;
    }
    if (!picked.length) return;
    setUploading(true);
    try {
      for (const file of picked) {
        const ref = await uploadFile(file, "SUBMISSION_ATTACHMENT", a.courseId);
        setFiles((prev) => [...prev, ref]);
      }
    } catch (e) {
      setStatus({ ok: false, message: errorMessage(e) });
    } finally {
      setUploading(false);
    }
  };

  const save = useMutation({
    mutationFn: (submit: boolean) => api.assignments.submit(a.id, { answerText: answer.trim() || null, attachmentFileIds: files.map((f) => f.id), submit }),
    onSuccess: (_, submit) => {
      setStatus({ ok: true, message: submit ? "Submitted. Your teacher has been notified." : "Draft saved." });
      void qc.invalidateQueries({ queryKey: ["assignments"] });
      void qc.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (e) => setStatus({ ok: false, message: errorMessage(e) }),
  });

  const confirmSubmit = () =>
    Alert.alert("Submit this assignment?", "You will not be able to change it unless your teacher returns it.", [
      { text: "Cancel", style: "cancel" },
      { text: "Submit", onPress: () => save.mutate(true) },
    ]);

  return (
    <Card className="gap-3">
      <Heading className="text-[15px]">Your work</Heading>
      <Banner state={status} />
      <Input label="Answer" value={answer} onChangeText={setAnswer} multiline placeholder="Write your answer or add notes for your teacher" />
      {files.map((f) => (
        <FileChip key={f.id} file={f} onRemove={() => setFiles((prev) => prev.filter((x) => x.id !== f.id))} />
      ))}
      <View className="flex-row gap-3">
        <Button variant="secondary" className="flex-1" icon={<Paperclip color={colors.ink} size={18} />} onPress={() => void attach("files")} loading={uploading}>
          {uploading ? "Uploading…" : "Attach files"}
        </Button>
        <Button variant="secondary" className="flex-1" icon={<Camera color={colors.ink} size={18} />} onPress={() => void attach("camera")} disabled={uploading}>
          Take photo
        </Button>
      </View>
      <View className="flex-row gap-3">
        <Button variant="ghost" className="flex-1" onPress={() => save.mutate(false)} loading={save.isPending && save.variables === false} disabled={uploading}>
          Save draft
        </Button>
        <Button className="flex-1" onPress={confirmSubmit} loading={save.isPending && save.variables === true} disabled={uploading || (!answer.trim() && files.length === 0)}>
          Submit
        </Button>
      </View>
    </Card>
  );
}
