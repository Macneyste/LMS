import { Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { Lock } from "lucide-react-native";
import { colors } from "@learnova/design-tokens";
import { AchievementIcon } from "@/components/icons";
import { QueryView, Screen } from "@/components/screen";
import { Card, Muted, ProgressBar } from "@/components/ui";
import { api } from "@/lib/api";
import { formatDate, toneOf } from "@/lib/format";
import { useMe } from "@/lib/session";

export default function AchievementsScreen() {
  const me = useMe();
  const list = useQuery({ queryKey: ["achievements", "list"], queryFn: () => api.achievements.list() });
  return (
    <Screen title="Achievements" back onRefresh={() => void list.refetch()} refreshing={list.isRefetching}>
      <QueryView query={list}>
        {(a) => (
          <>
            <Card className="mb-4 gap-2">
              <Text className="font-bold text-[18px] text-ink">{`${a.earnedCount} of ${a.totalCount} badges earned`}</Text>
              <ProgressBar value={a.totalCount ? (a.earnedCount / a.totalCount) * 100 : 0} height={8} />
            </Card>
            <View className="flex-row flex-wrap justify-between gap-y-3">
              {a.items.map((item) => {
                const tone = item.earned ? toneOf(item.color) : { fg: colors.mutedLight, bg: colors.background };
                return (
                  <Card key={item.id} className="w-[48.5%] items-center gap-2 p-4" accessible accessibilityLabel={`${item.title}. ${item.earned ? "Earned" : `${item.progress}% there`}. ${item.description}`}>
                    <View className="h-14 w-14 items-center justify-center rounded-full" style={{ backgroundColor: tone.bg }}>
                      {item.earned ? <AchievementIcon icon={item.icon} color={tone.fg} size={26} /> : <Lock color={colors.mutedLight} size={22} />}
                    </View>
                    <Text numberOfLines={1} className="font-semibold text-[14px] text-ink">
                      {item.title}
                    </Text>
                    <Muted numberOfLines={2} className="text-center">
                      {item.description}
                    </Muted>
                    {item.earned ? (
                      <Muted className="font-medium text-success-600">{item.earnedAt ? `Earned ${formatDate(item.earnedAt, me.timezone)}` : "Earned"}</Muted>
                    ) : (
                      <View className="w-full gap-1">
                        <ProgressBar value={item.progress} />
                        <Muted className="text-center">{`${item.current}/${item.threshold}`}</Muted>
                      </View>
                    )}
                  </Card>
                );
              })}
            </View>
          </>
        )}
      </QueryView>
    </Screen>
  );
}
