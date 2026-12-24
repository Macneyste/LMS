import { useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AttendanceStatus, LiveClass } from "@learnova/shared-types";
import { tones } from "@learnova/design-tokens";
import { QueryView, Screen } from "@/components/screen";
import { Avatar, Badge, Banner, Body, Button, Card, Empty, Heading, Muted } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { formatDate, formatTime, humanize } from "@/lib/format";
import { useMe } from "@/lib/session";

const options: { value: AttendanceStatus; label: string; tone: { fg: string; bg: string } }[] = [
  { value: "PRESENT", label: "P", tone: tones.success },
  { value: "LATE", label: "L", tone: tones.warning },
  { value: "ABSENT", label: "A", tone: tones.danger },
  { value: "EXCUSED", label: "E", tone: tones.info },
];
const names: Record<AttendanceStatus, string> = { PRESENT: "Present", LATE: "Late", ABSENT: "Absent", EXCUSED: "Excused" };

const classTone: Record<string, { fg: string; bg: string }> = { SCHEDULED: tones.info, LIVE: tones.success, COMPLETED: tones.primary, CANCELLED: tones.danger };

/**
 * Start and end the class. Students are notified when it starts; the video
 * room itself runs in the web app, which uses LiveKit's browser SDK.
 */
function ClassControls({ liveClass }: { liveClass: LiveClass }) {
  const qc = useQueryClient();
  const refresh = () => {
    for (const key of ["attendance", "live-classes", "dashboard", "calendar"]) void qc.invalidateQueries({ queryKey: [key] });
  };
  const start = useMutation({
    mutationFn: () => api.liveClasses.start(liveClass.id),
    onSuccess: () => {
      refresh();
      Alert.alert("Class started", "Your students have been told the class is live. Open the class in the Learnova web app to run the video room.");
    },
    onError: (e) => Alert.alert("Class not started", errorMessage(e)),
  });
  const end = useMutation({
    mutationFn: () => api.liveClasses.end(liveClass.id),
    onSuccess: refresh,
    onError: (e) => Alert.alert("Class not ended", errorMessage(e)),
  });
  const confirmEnd = () =>
    Alert.alert("End this class?", "Everyone still in the video room is disconnected.", [
      { text: "Cancel", style: "cancel" },
      { text: "End class", style: "destructive", onPress: () => end.mutate() },
    ]);

  if (liveClass.status === "SCHEDULED") return <Button onPress={() => start.mutate()} loading={start.isPending}>Start class</Button>;
  if (liveClass.status === "LIVE") return <Button variant="danger" onPress={confirmEnd} loading={end.isPending}>End class</Button>;
  return null;
}

/** Attendance roster. The API only returns rosters for classes in the teacher's own courses. */
export default function TakeAttendance() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  const qc = useQueryClient();
  const roster = useQuery({ queryKey: ["attendance", "roster", id], queryFn: () => api.attendance.roster(id) });
  // Changes made on this screen, layered over what is already recorded.
  const [edits, setEdits] = useState<Record<string, AttendanceStatus>>({});
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const recorded: Record<string, AttendanceStatus> = {};
  for (const r of roster.data?.roster ?? []) if (r.status) recorded[r.student.id] = r.status as AttendanceStatus;
  const marks = { ...recorded, ...edits };

  const save = useMutation({
    mutationFn: () => api.attendance.bulk({ liveClassId: id, records: Object.entries(marks).map(([studentId, s]) => ({ studentId, status: s })) }),
    onSuccess: (r) => {
      setEdits({});
      setStatus({ ok: true, message: `Saved attendance for ${r.saved} students.` });
      for (const key of ["attendance", "live-classes", "dashboard"]) void qc.invalidateQueries({ queryKey: [key] });
    },
    onError: (e) => setStatus({ ok: false, message: errorMessage(e) }),
  });

  return (
    <Screen title="Attendance" back onRefresh={() => void roster.refetch()} refreshing={roster.isRefetching}>
      <QueryView query={roster}>
        {({ liveClass, roster: students }) => {
          const marked = students.filter((s) => marks[s.student.id]).length;
          const markAll = (value: AttendanceStatus) => setEdits(Object.fromEntries(students.map((s) => [s.student.id, value])));
          return (
            <View className="gap-4">
              <Card className="gap-1">
                <View className="flex-row items-center gap-2">
                  <Heading className="flex-1 text-[17px]">{liveClass.title}</Heading>
                  <Badge label={humanize(liveClass.status)} fg={(classTone[liveClass.status] ?? tones.info).fg} bg={(classTone[liveClass.status] ?? tones.info).bg} />
                </View>
                <Muted className="text-[13px]">{`${liveClass.course.title} · ${formatDate(liveClass.startTime, me.timezone)}, ${formatTime(liveClass.startTime, me.timezone)}`}</Muted>
                <Muted>{`${marked} of ${students.length} marked`}</Muted>
              </Card>
              <ClassControls liveClass={liveClass} />
              <Banner state={status} />
              {students.length === 0 ? (
                <Empty title="No students enrolled" />
              ) : (
                <>
                  <View className="flex-row gap-3">
                    <Button variant="ghost" className="flex-1" onPress={() => markAll("PRESENT")}>
                      All present
                    </Button>
                    <Button variant="secondary" className="flex-1" onPress={() => markAll("ABSENT")}>
                      All absent
                    </Button>
                  </View>
                  {students.map(({ student }) => (
                    <Card key={student.id} className="flex-row items-center gap-3 p-3">
                      <Avatar name={student.fullName} url={student.avatarUrl} size={36} />
                      <View className="flex-1">
                        <Body numberOfLines={1} className="font-medium text-ink">
                          {student.fullName}
                        </Body>
                        {student.studentNumber ? <Muted>{student.studentNumber}</Muted> : null}
                      </View>
                      <View accessibilityRole="radiogroup" accessibilityLabel={`Attendance for ${student.fullName}`} className="flex-row gap-1.5">
                        {options.map((o) => {
                          const active = marks[student.id] === o.value;
                          return (
                            <Pressable
                              key={o.value}
                              accessibilityRole="radio"
                              accessibilityLabel={names[o.value]}
                              accessibilityState={{ checked: active }}
                              onPress={() => setEdits((m) => ({ ...m, [student.id]: o.value }))}
                              className="h-9 w-9 items-center justify-center rounded-[10px]"
                              style={{ backgroundColor: active ? o.tone.fg : o.tone.bg }}
                            >
                              <Text className="font-bold text-[13px]" style={{ color: active ? "#fff" : o.tone.fg }}>
                                {o.label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </Card>
                  ))}
                  <Muted className="text-center">P present · L late (counts as attended) · A absent · E excused</Muted>
                  <Button onPress={() => save.mutate()} loading={save.isPending} disabled={marked === 0}>
                    Save attendance
                  </Button>
                </>
              )}
            </View>
          );
        }}
      </QueryView>
    </Screen>
  );
}
