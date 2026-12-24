import { useState } from "react";
import { Alert, View } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { useQuery } from "@tanstack/react-query";
import { FileText, FolderOpen, Link2 } from "lucide-react-native";
import { colors } from "@learnova/design-tokens";
import { QueryView, Screen } from "@/components/screen";
import { Body, Empty, Input, Muted, Row } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";

/** Resources in this teacher's courses plus the shared library. The API leaves out every other course. */
export default function TeacherResources() {
  const [search, setSearch] = useState("");
  const term = search.trim();
  const resources = useQuery({ queryKey: ["resources", "all", term], queryFn: () => api.resources.list({ pageSize: 100, search: term || undefined }) });

  const open = async (id: string) => {
    try {
      const { url } = await api.resources.open(id);
      if (url) await WebBrowser.openBrowserAsync(url);
    } catch (e) {
      Alert.alert("Resource not available", errorMessage(e));
    }
  };

  return (
    <Screen title="Resources" back onRefresh={() => void resources.refetch()} refreshing={resources.isRefetching}>
      <Input label="Search" value={search} onChangeText={setSearch} placeholder="Title or description" autoCapitalize="none" />
      <View className="mt-4">
        <QueryView query={resources}>
          {({ data }) =>
            data.length === 0 ? (
              <Empty title={term ? "No resources match" : "No resources yet"} message="Files and links shared with your courses appear here." icon={<FolderOpen color={colors.mutedLight} size={28} />} />
            ) : (
              <View className="gap-3">
                {data.map((r) => (
                  <Row key={r.id} onPress={() => void open(r.id)} accessibilityLabel={`Open ${r.title}`}>
                    {r.file ? <FileText color={colors.primary} size={20} /> : <Link2 color={colors.primary} size={20} />}
                    <View className="flex-1">
                      <Body className="font-medium text-ink">{r.title}</Body>
                      <Muted numberOfLines={1}>{[r.course?.title ?? "All courses", r.type.toLowerCase(), `${r.downloadCount} opens`].join(" · ")}</Muted>
                    </View>
                  </Row>
                ))}
              </View>
            )
          }
        </QueryView>
      </View>
    </Screen>
  );
}
