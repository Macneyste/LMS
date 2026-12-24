import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import type { CalendarItem } from "@learnova/shared-types";
import { colors } from "@learnova/design-tokens";
import { QueryView, Screen } from "@/components/screen";
import { Card, Empty, Heading, Muted, Row } from "@/components/ui";
import { api } from "@/lib/api";
import { dateKey, formatInZone, formatTime, humanize, monthRange, todayKey, toneOf } from "@/lib/format";
import { mobileHref } from "@/lib/links";
import { segmentOf, useMe } from "@/lib/session";

const weekdays = ["S", "M", "T", "W", "T", "F", "S"];

function shiftMonth(key: string, months: number) {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + months, 1, 12));
  return d.toISOString().slice(0, 10);
}

/** Month view of classes, deadlines, study sessions and events for any role. */
export function CalendarScreen() {
  const me = useMe();
  const segment = segmentOf(me.role);
  const zone = me.timezone;
  const today = todayKey(zone);
  const [selected, setSelected] = useState(today);
  const month = selected.slice(0, 7);
  const range = monthRange(`${month}-01`, zone);
  const feed = useQuery({ queryKey: ["calendar", month], queryFn: () => api.calendar.feed({ from: range.from, to: range.to }) });

  const byDay = useMemo(() => {
    const map = new Map<string, CalendarItem[]>();
    for (const item of feed.data ?? []) {
      const key = item.allDay ? item.start.slice(0, 10) : dateKey(item.start, zone);
      map.set(key, [...(map.get(key) ?? []), item]);
    }
    return map;
  }, [feed.data, zone]);

  const cells: (string | null)[] = [...Array<null>(range.firstWeekday).fill(null), ...Array.from({ length: range.days }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)];
  const dayItems = byDay.get(selected) ?? [];

  return (
    <Screen title="Calendar" back onRefresh={() => void feed.refetch()} refreshing={feed.isRefetching}>
      <Card className="gap-3">
        <View className="flex-row items-center justify-between">
          <Pressable accessibilityRole="button" accessibilityLabel="Previous month" hitSlop={10} onPress={() => setSelected(shiftMonth(selected, -1))}>
            <ChevronLeft color={colors.ink} size={20} />
          </Pressable>
          <Heading>{formatInZone(`${month}-15T12:00:00Z`, "MMMM yyyy", "UTC")}</Heading>
          <Pressable accessibilityRole="button" accessibilityLabel="Next month" hitSlop={10} onPress={() => setSelected(shiftMonth(selected, 1))}>
            <ChevronRight color={colors.ink} size={20} />
          </Pressable>
        </View>
        <View className="flex-row">
          {weekdays.map((d, i) => (
            <Text key={i} className="flex-1 text-center font-semibold text-[11px] text-muted">
              {d}
            </Text>
          ))}
        </View>
        <View className="flex-row flex-wrap">
          {cells.map((key, i) => {
            if (!key) return <View key={`blank-${i}`} style={{ width: `${100 / 7}%` }} />;
            const active = key === selected;
            const items = byDay.get(key) ?? [];
            return (
              <Pressable
                key={key}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`${formatInZone(`${key}T12:00:00Z`, "d MMMM", "UTC")}${items.length ? `, ${items.length} events` : ""}`}
                onPress={() => setSelected(key)}
                style={{ width: `${100 / 7}%` }}
                className="items-center py-1"
              >
                <View className={`h-9 w-9 items-center justify-center rounded-full ${active ? "bg-primary" : key === today ? "bg-primary-light" : ""}`}>
                  <Text className={`font-semibold text-[14px] ${active ? "text-white" : "text-ink"}`}>{Number(key.slice(8))}</Text>
                </View>
                <View className="mt-0.5 h-1.5 flex-row gap-0.5">
                  {items.slice(0, 3).map((it) => (
                    <View key={it.id} className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: toneOf(it.color).fg }} />
                  ))}
                </View>
              </Pressable>
            );
          })}
        </View>
      </Card>

      <View className="mb-3 mt-6 flex-row items-center justify-between">
        <Heading>{selected === today ? "Today" : formatInZone(`${selected}T12:00:00Z`, "EEEE, d MMMM", "UTC")}</Heading>
        {selected !== today ? (
          <Pressable accessibilityRole="button" onPress={() => setSelected(today)} hitSlop={8}>
            <Text className="font-semibold text-[13px] text-primary">Today</Text>
          </Pressable>
        ) : null}
      </View>
      <QueryView query={feed}>
        {() =>
          dayItems.length === 0 ? (
            <Empty title="Nothing scheduled" message={me.role === "STUDENT" ? "Classes, deadlines and study sessions appear here." : "Classes, deadlines and events appear here."} />
          ) : (
            <View className="gap-3">
              {dayItems.map((it) => {
                const tone = toneOf(it.color);
                const href = mobileHref(segment, it.link);
                return (
                  <Row key={`${it.source}-${it.id}`} onPress={href ? () => router.push(href as never) : undefined} accessibilityLabel={it.title}>
                    <View className="h-10 w-1 rounded-full" style={{ backgroundColor: tone.fg }} />
                    <View className="flex-1">
                      <Heading className="text-[14px]">{it.title}</Heading>
                      <Muted>{`${it.allDay ? "All day" : `${formatTime(it.start, zone)} – ${formatTime(it.end, zone)}`} · ${humanize(it.source === "liveClass" ? "Live class" : it.source === "studyPlan" ? "Study session" : it.source)}`}</Muted>
                    </View>
                  </Row>
                );
              })}
            </View>
          )
        }
      </QueryView>
      <Muted className="mt-4 text-center">{`Times shown in ${zone}`}</Muted>
    </Screen>
  );
}
