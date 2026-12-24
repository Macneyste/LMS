import { useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { router } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { UserPlus, UserRoundCheck, X } from "lucide-react-native";
import type { Enrollment } from "@learnova/shared-types";
import { colors, tones } from "@learnova/design-tokens";
import { QueryView, Screen } from "@/components/screen";
import { Avatar, Badge, Body, Empty, Input, Muted, ProgressBar, Row, Segments } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { formatShortDate, humanize } from "@/lib/format";
import { useZone } from "@/lib/session";

type Status = "ACTIVE" | "COMPLETED" | "DROPPED";
const statusTone: Record<string, { fg: string; bg: string }> = { ACTIVE: tones.success, COMPLETED: tones.info, DROPPED: tones.danger };

/** Every enrollment, filtered by status and searched by student or course. Dropping keeps the student's records. */
export default function AdminEnrollments() {
  const zone = useZone();
  const qc = useQueryClient();
  const [status, setStatus] = useState<Status>("ACTIVE");
  const [search, setSearch] = useState("");
  const term = search.trim();
  const list = useQuery({ queryKey: ["enrollments", status, term], queryFn: () => api.enrollments.list({ status, search: term || undefined, pageSize: 50 }) });

  const drop = useMutation({
    mutationFn: (id: string) => api.enrollments.drop(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["enrollments"] });
      void qc.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (e) => Alert.alert("Enrollment not dropped", errorMessage(e)),
  });

  const confirmDrop = (e: Enrollment) =>
    Alert.alert(`Drop ${e.student.fullName}?`, `They lose access to ${e.course.title}. Their grades, attendance and progress are kept.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Drop", style: "destructive", onPress: () => drop.mutate(e.id) },
    ]);

  const addButton = (
    <Pressable accessibilityRole="button" accessibilityLabel="Enroll a student" onPress={() => router.push("/admin/enrollments/new")} className="h-11 w-11 items-center justify-center rounded-[14px] bg-primary">
      <UserPlus color="#fff" size={20} />
    </Pressable>
  );

  return (
    <Screen title="Enrollments" back right={addButton} onRefresh={() => void list.refetch()} refreshing={list.isRefetching}>
      <View className="gap-3">
        <Input label="Search" value={search} onChangeText={setSearch} placeholder="Student or course" autoCapitalize="none" />
        <Segments
          value={status}
          onChange={setStatus}
          options={[
            { value: "ACTIVE", label: "Active" },
            { value: "COMPLETED", label: "Completed" },
            { value: "DROPPED", label: "Dropped" },
          ]}
        />
      </View>
      <View className="mt-4">
        <QueryView query={list}>
          {({ data, meta }) =>
            data.length === 0 ? (
              <Empty title="No enrollments" message={term ? "Try another name or course." : undefined} icon={<UserRoundCheck color={colors.mutedLight} size={28} />} />
            ) : (
              <View className="gap-3">
                <Muted>{`${meta.total} enrollment${meta.total === 1 ? "" : "s"}`}</Muted>
                {data.map((e) => {
                  const tone = statusTone[e.status] ?? tones.primary;
                  return (
                    <Row key={e.id} accessibilityLabel={`${e.student.fullName} in ${e.course.title}, ${humanize(e.status)}`}>
                      <Avatar name={e.student.fullName} url={e.student.avatarUrl} size={40} />
                      <View className="flex-1 gap-1">
                        <View className="flex-row items-center gap-2">
                          <Body className="flex-1 font-semibold text-ink">{e.student.fullName}</Body>
                          <Badge label={humanize(e.status)} fg={tone.fg} bg={tone.bg} />
                        </View>
                        <Muted numberOfLines={1}>{`${e.course.code} · ${e.course.title}`}</Muted>
                        <ProgressBar value={e.progress} />
                        <Muted>{`${Math.round(e.progress)}% complete · Enrolled ${formatShortDate(e.enrolledAt, zone)}`}</Muted>
                      </View>
                      {e.status === "ACTIVE" ? (
                        <Pressable accessibilityRole="button" accessibilityLabel={`Drop ${e.student.fullName} from ${e.course.title}`} hitSlop={8} onPress={() => confirmDrop(e)} className="h-10 w-10 items-center justify-center rounded-[12px]">
                          <X color={colors.danger} size={18} />
                        </Pressable>
                      ) : null}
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
