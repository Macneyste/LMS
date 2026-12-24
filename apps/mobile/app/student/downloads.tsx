import { Alert, Pressable, View } from "react-native";
import { useMutation } from "@tanstack/react-query";
import { FileText, HardDriveDownload, Trash2 } from "lucide-react-native";
import { colors } from "@learnova/design-tokens";
import { QueryView, Screen } from "@/components/screen";
import { Body, Empty, Muted, Row } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { formatShortDate } from "@/lib/format";
import { formatBytes, openDownload, removeDownload, useDownloads, type Download } from "@/lib/offline";
import { useZone } from "@/lib/session";

/** Course files saved on this device. They open without a connection. */
export default function DownloadsScreen() {
  const zone = useZone();
  const downloads = useDownloads();
  const remove = useMutation({ mutationFn: removeDownload, onError: (e) => Alert.alert("Not removed", errorMessage(e)) });

  const open = (d: Download) => openDownload(d).catch((e: unknown) => Alert.alert("Cannot open this file", errorMessage(e)));
  const confirmRemove = (d: Download) =>
    Alert.alert("Remove from this device?", `${d.title} will need to be downloaded again to read it offline.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => remove.mutate(d.fileId) },
    ]);

  return (
    <Screen title="Downloads" subtitle="Available without a connection" back onRefresh={() => void downloads.refetch()} refreshing={downloads.isRefetching}>
      <QueryView query={downloads}>
        {(items) =>
          items.length === 0 ? (
            <Empty
              title="Nothing saved yet"
              message="Open a lesson and tap the download button next to a resource to read it offline."
              icon={<HardDriveDownload color={colors.mutedLight} size={28} />}
            />
          ) : (
            <View className="gap-3">
              <Muted>{`${items.length} file${items.length === 1 ? "" : "s"} · ${formatBytes(items.reduce((sum, d) => sum + d.size, 0))}`}</Muted>
              {items.map((d) => (
                <Row key={d.fileId} onPress={() => void open(d)} accessibilityLabel={`Open ${d.title}`}>
                  <FileText color={colors.primary} size={20} />
                  <View className="flex-1">
                    <Body className="font-medium text-ink">{d.title}</Body>
                    <Muted numberOfLines={1}>{[d.courseTitle, formatBytes(d.size), `Saved ${formatShortDate(d.savedAt, zone)}`].filter(Boolean).join(" · ")}</Muted>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${d.title} from this device`}
                    onPress={() => confirmRemove(d)}
                    hitSlop={8}
                    className="h-10 w-10 items-center justify-center rounded-[12px]"
                  >
                    <Trash2 color={colors.danger} size={18} />
                  </Pressable>
                </Row>
              ))}
            </View>
          )
        }
      </QueryView>
    </Screen>
  );
}
