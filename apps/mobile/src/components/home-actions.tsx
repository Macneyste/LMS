import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Bell, MessagesSquare, type LucideIcon } from "lucide-react-native";
import { colors } from "@learnova/design-tokens";
import { api } from "@/lib/api";

function HeaderButton({ label, count, icon: Icon, onPress }: { label: string; count: number; icon: LucideIcon; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={count ? `${label}, ${count} unread` : label}
      onPress={onPress}
      className="h-11 w-11 items-center justify-center rounded-[14px] border border-line bg-card"
    >
      <Icon color={colors.ink} size={20} />
      {count ? <View className="absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full bg-danger" /> : null}
    </Pressable>
  );
}

/** Messages and notifications buttons for the top of each role's home screen. */
export function HomeActions({ segment, unreadNotifications = 0 }: { segment: "student" | "teacher" | "admin"; unreadNotifications?: number }) {
  // Same key as the unfiltered conversation list, so both share one cache entry.
  const conversations = useQuery({ queryKey: ["conversations", ""], queryFn: () => api.messages.conversations() });
  const unreadMessages = conversations.data?.reduce((sum, c) => sum + c.unreadCount, 0) ?? 0;
  return (
    <View className="flex-row gap-2">
      <HeaderButton label="Messages" count={unreadMessages} icon={MessagesSquare} onPress={() => router.push(`/${segment}/messages` as never)} />
      <HeaderButton label="Notifications" count={unreadNotifications} icon={Bell} onPress={() => router.push(`/${segment}/notifications` as never)} />
    </View>
  );
}
