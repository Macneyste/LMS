import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellOff } from "lucide-react-native";
import { colors } from "@learnova/design-tokens";
import { QueryView, Screen } from "@/components/screen";
import { Body, Button, Card, Empty, Heading, Muted } from "@/components/ui";
import { api } from "@/lib/api";
import { formatShortDate, formatTime } from "@/lib/format";
import { segmentOf, useMe } from "@/lib/session";

/** Map an API link ("/assignments/x") onto this role's screens, if the app has one. */
export function mobileHref(segment: string, link: string | null) {
  if (!link || !link.startsWith("/")) return null;
  const path = link.replace(/^\/assignments\/([^/]+)\/submissions$/, "/assignments/$1");
  const known = segment === "student" ? /^\/(assignments|courses|lessons)\/[^/]+$|^\/(grades|attendance|progress|achievements|calendar|planner)$/ : segment === "teacher" ? /^\/(assignments|classes)\/[^/]+$/ : /^\/(users|courses)\/[^/]+$/;
  return known.test(path) ? `/${segment}${path}` : null;
}

export function NotificationsScreen() {
  const me = useMe();
  const segment = segmentOf(me.role);
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["notifications", "list"], queryFn: () => api.notifications.list({ pageSize: 50 }) });
  const refresh = () => void qc.invalidateQueries({ queryKey: ["notifications"] });
  const readAll = useMutation({ mutationFn: api.notifications.readAll, onSuccess: refresh });
  const read = useMutation({ mutationFn: api.notifications.read, onSuccess: refresh });

  return (
    <Screen title="Notifications" back onRefresh={() => void list.refetch()} refreshing={list.isRefetching}>
      <QueryView query={list}>
        {({ data, meta }) =>
          data.length === 0 ? (
            <Empty title="You're all caught up" message="New grades, deadlines and messages will appear here." icon={<BellOff color={colors.mutedLight} size={28} />} />
          ) : (
            <View className="gap-3">
              {meta.unread ? (
                <Button variant="ghost" onPress={() => readAll.mutate()} loading={readAll.isPending}>
                  {`Mark all ${meta.unread} as read`}
                </Button>
              ) : null}
              {data.map((n) => {
                const href = mobileHref(segment, n.link);
                return (
                  <Pressable
                    key={n.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${n.readAt ? "" : "Unread. "}${n.title}`}
                    onPress={() => {
                      if (!n.readAt) read.mutate(n.id);
                      if (href) router.push(href as never);
                    }}
                  >
                    <Card className="flex-row gap-3">
                      <View className="mt-1.5 h-2.5 w-2.5 rounded-full" style={{ backgroundColor: n.readAt ? "transparent" : colors.primary }} />
                      <View className="flex-1 gap-1">
                        <Heading className="text-[14px]">{n.title}</Heading>
                        {n.body ? <Body numberOfLines={3}>{n.body}</Body> : null}
                        <Muted>{`${formatShortDate(n.createdAt, me.timezone)} · ${formatTime(n.createdAt, me.timezone)}`}</Muted>
                      </View>
                    </Card>
                  </Pressable>
                );
              })}
            </View>
          )
        }
      </QueryView>
    </Screen>
  );
}
