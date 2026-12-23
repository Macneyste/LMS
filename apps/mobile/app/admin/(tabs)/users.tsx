import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Users } from "lucide-react-native";
import { USER_STATUS_LABELS } from "@learnova/constants";
import { colors } from "@learnova/design-tokens";
import { QueryView, Screen } from "@/components/screen";
import { Avatar, Badge, Body, Empty, Input, Muted, Row, Segments } from "@/components/ui";
import { api } from "@/lib/api";
import { userStatusTone } from "@/lib/status";

type Kind = "students" | "teachers";

export default function AdminUsers() {
  const [kind, setKind] = useState<Kind>("students");
  const [search, setSearch] = useState("");
  const q = search.trim();
  const list = useQuery({
    queryKey: [kind, "list", q],
    queryFn: () => (kind === "students" ? api.students.list({ search: q || undefined, pageSize: 50 }) : api.teachers.list({ search: q || undefined, pageSize: 50 })),
    placeholderData: keepPreviousData,
  });

  return (
    <Screen title="Users" onRefresh={() => void list.refetch()} refreshing={list.isRefetching}>
      <View className="gap-3">
        <Segments
          value={kind}
          onChange={setKind}
          options={[
            { value: "students", label: "Students" },
            { value: "teachers", label: "Teachers" },
          ]}
        />
        <Input label="Search" value={search} onChangeText={setSearch} placeholder="Name, email or ID" autoCapitalize="none" returnKeyType="search" />
      </View>
      <View className="mt-4">
        <QueryView query={list}>
          {({ data, meta }) =>
            data.length === 0 ? (
              <Empty title={q ? "No matches" : `No ${kind} yet`} icon={<Users color={colors.mutedLight} size={28} />} />
            ) : (
              <View className="gap-2">
                <Muted>{`${meta.total} ${kind}`}</Muted>
                {data.map((u) => {
                  const tone = userStatusTone[u.status];
                  return (
                    <Row key={u.id} className="p-3" onPress={() => router.push(`/admin/users/${u.id}`)} accessibilityLabel={`${u.fullName}, ${USER_STATUS_LABELS[u.status]}`}>
                      <Avatar name={u.fullName} url={u.avatarUrl} size={40} />
                      <View className="flex-1">
                        <Body numberOfLines={1} className="font-medium text-ink">
                          {u.fullName}
                        </Body>
                        <Muted numberOfLines={1}>{[u.identifier, u.email].filter(Boolean).join(" · ")}</Muted>
                      </View>
                      <Badge label={USER_STATUS_LABELS[u.status]} fg={tone.fg} bg={tone.bg} />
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
