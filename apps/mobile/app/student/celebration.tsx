import { Text, View } from "react-native";
import { router } from "expo-router";
import Animated, { ZoomIn } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AchievementIcon } from "@/components/icons";
import { Button, Loading } from "@/components/ui";
import { api } from "@/lib/api";
import { toneOf } from "@/lib/format";

/** Shown once per newly earned badge; acknowledging it marks it celebrated. */
export default function CelebrationScreen() {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ["achievements", "celebration"], queryFn: api.achievements.celebration });
  const badge = query.data?.achievement;
  const done = useMutation({
    mutationFn: async (next: "back" | "all") => {
      if (badge) await api.achievements.celebrate(badge.id);
      return next;
    },
    onSettled: (next) => {
      void qc.invalidateQueries({ queryKey: ["achievements"] });
      if (next === "all") router.replace("/student/achievements");
      else if (router.canGoBack()) router.back();
      else router.replace("/student");
    },
  });

  if (query.isPending) return <Loading />;
  const tone = toneOf(badge?.color);

  return (
    <SafeAreaView className="flex-1 bg-night">
      <View className="flex-1 items-center justify-center gap-5 px-8">
        {badge ? (
          <>
            <Text className="font-semibold text-[14px] uppercase tracking-widest text-primary-soft">Achievement unlocked</Text>
            <Animated.View entering={ZoomIn.duration(350)} className="h-36 w-36 items-center justify-center rounded-full" style={{ backgroundColor: tone.bg }}>
              <AchievementIcon icon={badge.icon} color={tone.fg} size={64} />
            </Animated.View>
            <Text accessibilityRole="header" className="text-center font-extrabold text-[28px] text-white">
              {badge.title}
            </Text>
            <Text className="text-center font-sans text-[15px] leading-6 text-white/80">{badge.description}</Text>
            {badge.points ? <Text className="font-bold text-[16px] text-warning">{`+${badge.points} points`}</Text> : null}
            {query.data?.earnedCount != null && query.data.totalCount ? (
              <Text className="font-sans text-[13px] text-white/70">{`${query.data.earnedCount} of ${query.data.totalCount} badges earned`}</Text>
            ) : null}
          </>
        ) : (
          <Text className="text-center font-semibold text-[18px] text-white">No new badges right now. Keep going!</Text>
        )}
      </View>
      <View className="gap-3 px-6 pb-6">
        <Button onPress={() => done.mutate("back")} loading={done.isPending}>
          Continue
        </Button>
        <Button variant="secondary" onPress={() => done.mutate("all")} disabled={done.isPending}>
          View all achievements
        </Button>
      </View>
    </SafeAreaView>
  );
}
