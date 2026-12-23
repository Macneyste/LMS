import { useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ChevronLeft, ChevronRight, Circle, Plus, Video } from "lucide-react-native";
import type { StudyPlan, StudyPlanKind } from "@learnova/shared-types";
import { colors, tones } from "@learnova/design-tokens";
import { QueryView, Screen } from "@/components/screen";
import { Badge, Banner, Button, Card, Empty, Heading, Input, Muted, ProgressBar, SectionHeader, Segments } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { formatInZone, formatTime, shiftDateKey, todayKey, toneOf, zonedToIso } from "@/lib/format";
import { useMe } from "@/lib/session";

/** Study Planner: a week strip, the selected day's plan, and active goals. */
export default function PlannerScreen() {
  const me = useMe();
  const zone = me.timezone;
  const [day, setDay] = useState(() => todayKey(zone));
  const [adding, setAdding] = useState(false);
  const qc = useQueryClient();

  const plans = useQuery({ queryKey: ["study-plans", day], queryFn: () => api.planner.plans({ date: day }) });
  const summary = useQuery({ queryKey: ["study-plans", "summary", day], queryFn: () => api.planner.summary(day) });
  const goals = useQuery({ queryKey: ["study-goals", "ACTIVE"], queryFn: () => api.planner.goals("ACTIVE") });

  const complete = useMutation({
    mutationFn: (id: string) => api.planner.completePlan(id),
    onSuccess: (plan) => {
      void qc.invalidateQueries({ queryKey: ["study-plans"] });
      void qc.invalidateQueries({ queryKey: ["dashboard"] });
      if (plan.achievements?.length) {
        void qc.invalidateQueries({ queryKey: ["achievements"] });
        router.push("/student/celebration");
      }
    },
    onError: (e) => Alert.alert("Could not update the plan", errorMessage(e)),
  });

  const week = Array.from({ length: 7 }, (_, i) => shiftDateKey(day, i - 3));

  return (
    <Screen title="Study Planner" onRefresh={() => void Promise.all([plans.refetch(), summary.refetch(), goals.refetch()])} refreshing={plans.isRefetching}>
      <Card className="gap-3">
        <Heading>{formatInZone(`${day}T12:00:00Z`, "MMMM yyyy", "UTC")}</Heading>
        <View className="flex-row items-center justify-between">
          <Pressable accessibilityRole="button" accessibilityLabel="Previous week" hitSlop={8} onPress={() => setDay(shiftDateKey(day, -7))}>
            <ChevronLeft color={colors.muted} size={20} />
          </Pressable>
          {week.map((key) => {
            const active = key === day;
            const date = `${key}T12:00:00Z`;
            return (
              <Pressable
                key={key}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={formatInZone(date, "EEEE d MMMM", "UTC")}
                onPress={() => setDay(key)}
                className={`w-10 items-center rounded-[14px] py-2 ${active ? "bg-primary" : "border border-line bg-card"}`}
              >
                <Text className={`font-medium text-[11px] ${active ? "text-white" : "text-muted"}`}>{formatInZone(date, "EEE", "UTC")}</Text>
                <Text className={`font-bold text-[16px] ${active ? "text-white" : "text-ink"}`}>{formatInZone(date, "d", "UTC")}</Text>
              </Pressable>
            );
          })}
          <Pressable accessibilityRole="button" accessibilityLabel="Next week" hitSlop={8} onPress={() => setDay(shiftDateKey(day, 7))}>
            <ChevronRight color={colors.muted} size={20} />
          </Pressable>
        </View>
      </Card>

      <View className="mb-3 mt-6 flex-row items-center justify-between">
        <Heading>{day === todayKey(zone) ? "Today's Plan" : "Plan"}</Heading>
        {summary.data ? <Muted>{`${summary.data.completedSessions}/${summary.data.plannedSessions} sessions done`}</Muted> : null}
      </View>

      {adding ? <PlanForm day={day} zone={zone} onDone={() => setAdding(false)} /> : null}

      <QueryView query={plans}>
        {(list) =>
          list.length === 0 ? (
            <Empty title="Nothing planned" message="Add a study session to build your routine." />
          ) : (
            <View className="gap-3">
              {list.map((p) => (
                <PlanRow key={`${p.source}-${p.id}`} plan={p} zone={zone} onComplete={() => complete.mutate(p.id)} busy={complete.isPending && complete.variables === p.id} />
              ))}
            </View>
          )
        }
      </QueryView>

      {!adding ? (
        <Button variant="ghost" className="mt-4" icon={<Plus color={colors.primary} size={18} />} onPress={() => setAdding(true)}>
          Add study session
        </Button>
      ) : null}

      <SectionHeader title="Study Goals" />
      <QueryView query={goals}>
        {(list) =>
          list.length === 0 ? (
            <Empty title="No active goals" message="Goals you set on the web app appear here." />
          ) : (
            <Card className="gap-4">
              {list.map((g) => (
                <View key={g.id} className="gap-1.5">
                  <View className="flex-row justify-between gap-3">
                    <Heading className="flex-1 text-[14px]">{g.title}</Heading>
                    <Text className="font-bold text-[14px] text-primary">{`${g.progress}%`}</Text>
                  </View>
                  <ProgressBar value={g.progress} />
                  {g.targetDate ? <Muted>{`Target: ${formatInZone(`${g.targetDate}T12:00:00Z`, "dd MMM yyyy", "UTC")}`}</Muted> : null}
                </View>
              ))}
            </Card>
          )
        }
      </QueryView>
    </Screen>
  );
}

function PlanRow({ plan, zone, onComplete, busy }: { plan: StudyPlan; zone: string; onComplete: () => void; busy: boolean }) {
  const tone = plan.course ? toneOf(plan.course.color) : tones.primary;
  const done = plan.status === "COMPLETED";
  const isClass = plan.source === "liveClass";
  return (
    <View className="flex-row gap-3">
      <Text className="w-[68px] pt-4 font-semibold text-[12px] text-ink-soft">{formatTime(plan.startsAt, zone)}</Text>
      <Card className="flex-1 flex-row items-center gap-3 overflow-hidden pl-5">
        <View className="absolute bottom-0 left-0 top-0 w-1.5" style={{ backgroundColor: tone.fg }} />
        {isClass ? (
          <Video color={tone.fg} size={20} />
        ) : (
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: done, busy }}
            accessibilityLabel={`Mark ${plan.title} done`}
            disabled={done || busy}
            onPress={onComplete}
            hitSlop={8}
          >
            {done ? <CheckCircle2 color={colors.success600} size={22} /> : <Circle color={colors.lineStrong} size={22} />}
          </Pressable>
        )}
        <View className="flex-1">
          <Heading className={`text-[14px] ${done ? "text-muted line-through" : ""}`}>{plan.title}</Heading>
          <Muted>{`${formatTime(plan.startsAt, zone)} – ${formatTime(plan.endsAt, zone)}`}</Muted>
        </View>
        {isClass ? <Badge label="Class" fg={tones.info.fg} bg={tones.info.bg} /> : null}
      </Card>
    </View>
  );
}

const kinds: { value: StudyPlanKind; label: string }[] = [
  { value: "STUDY", label: "Study" },
  { value: "REVISION", label: "Revision" },
  { value: "BREAK", label: "Break" },
];

function PlanForm({ day, zone, onDone }: { day: string; zone: string; onDone: () => void }) {
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<StudyPlanKind>("STUDY");
  const [start, setStart] = useState("16:00");
  const [end, setEnd] = useState("17:00");
  const [error, setError] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: () => {
      const startsAt = zonedToIso(day, start, zone);
      const endsAt = zonedToIso(day, end, zone);
      if (!startsAt || !endsAt) throw new Error("Enter times as HH:MM, for example 16:30.");
      return api.planner.createPlan({ title, kind, startsAt, endsAt });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["study-plans"] });
      onDone();
    },
    onError: (e) => setError(errorMessage(e)),
  });
  return (
    <Card className="mb-3 gap-3">
      <Banner state={error ? { ok: false, message: error } : null} />
      <Input label="Title" value={title} onChangeText={setTitle} placeholder="Revise binary trees" />
      <Segments value={kind} options={kinds} onChange={setKind} />
      <View className="flex-row gap-3">
        <Input className="flex-1" label="Starts (HH:MM)" value={start} onChangeText={setStart} keyboardType="numbers-and-punctuation" maxLength={5} />
        <Input className="flex-1" label="Ends (HH:MM)" value={end} onChangeText={setEnd} keyboardType="numbers-and-punctuation" maxLength={5} />
      </View>
      <View className="flex-row gap-3">
        <Button variant="secondary" className="flex-1" onPress={onDone}>
          Cancel
        </Button>
        <Button className="flex-1" onPress={() => create.mutate()} loading={create.isPending} disabled={!title.trim()}>
          Add
        </Button>
      </View>
    </Card>
  );
}
