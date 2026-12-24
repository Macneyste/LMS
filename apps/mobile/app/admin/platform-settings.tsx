import { Pressable, Switch, Text, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Minus, Plus } from "lucide-react-native";
import type { SystemSettings } from "@learnova/validation";
import { colors } from "@learnova/design-tokens";
import { QueryView, Screen } from "@/components/screen";
import { Banner, Body, Card, Heading, Muted } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";

type Section = "academic" | "notifications" | "attendance" | "security";
const KEY = ["settings", "system"] as const;

function Toggle({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View className="flex-row items-center gap-3 py-1">
      <View className="flex-1">
        <Body className="font-medium text-ink">{label}</Body>
        {hint ? <Muted>{hint}</Muted> : null}
      </View>
      <Switch accessibilityLabel={label} value={value} onValueChange={onChange} trackColor={{ true: colors.primary, false: colors.line }} thumbColor="#ffffff" />
    </View>
  );
}

/** A bounded number with − and + buttons; the limits match the API's validation. */
function Stepper({ label, value, unit, min, max, step = 1, onChange }: { label: string; value: number; unit: string; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  const set = (v: number) => onChange(Math.min(max, Math.max(min, v)));
  const button = (icon: typeof Minus, next: number, name: string, disabled: boolean) => {
    const Icon = icon;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${name} ${label}`}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => set(next)}
        className="h-10 w-10 items-center justify-center rounded-[12px] border border-line bg-card"
        style={{ opacity: disabled ? 0.4 : 1 }}
      >
        <Icon color={colors.ink} size={16} />
      </Pressable>
    );
  };
  return (
    <View className="flex-row items-center gap-3 py-1">
      <Body className="flex-1 font-medium text-ink">{label}</Body>
      {button(Minus, value - step, "Decrease", value <= min)}
      <Text accessibilityLabel={`${label}: ${value} ${unit}`} className="min-w-[64px] text-center font-semibold text-[14px] text-ink">{`${value}${unit ? ` ${unit}` : ""}`}</Text>
      {button(Plus, value + step, "Increase", value >= max)}
    </View>
  );
}

/** Administrator-only rules that apply to everyone. Institution details and the grading scale are edited on the web. */
export default function PlatformSettingsScreen() {
  const qc = useQueryClient();
  const settings = useQuery({ queryKey: KEY, queryFn: () => api.settings.system() as Promise<unknown> as Promise<SystemSettings> });
  const save = useMutation({
    mutationFn: (patch: Partial<SystemSettings>) => api.settings.updateSystem(patch) as Promise<unknown> as Promise<SystemSettings>,
    onMutate: async (patch) => {
      await qc.cancelQueries({ queryKey: KEY });
      const previous = qc.getQueryData<SystemSettings>(KEY);
      if (previous) qc.setQueryData<SystemSettings>(KEY, { ...previous, ...patch });
      return { previous };
    },
    onError: (_e, _p, context) => {
      if (context?.previous) qc.setQueryData(KEY, context.previous);
    },
    onSuccess: (data) => qc.setQueryData(KEY, data),
  });

  return (
    <Screen title="Platform settings" back onRefresh={() => void settings.refetch()} refreshing={settings.isRefetching}>
      <QueryView query={settings}>
        {(s) => {
          // The API replaces a whole section, so every change sends the section in full.
          const update = <K extends Section>(section: K, values: Partial<SystemSettings[K]>) => save.mutate({ [section]: { ...s[section], ...values } } as Partial<SystemSettings>);
          return (
            <View className="gap-4">
              <Banner state={save.isError ? { ok: false, message: errorMessage(save.error, "The setting was not saved. Please try again.") } : null} />

              <Card className="gap-2">
                <Heading className="text-[15px]">Messaging</Heading>
                <Toggle label="Students can message classmates" hint="Teachers and administrators can always be messaged" value={s.academic.allowStudentMessaging} onChange={(v) => update("academic", { allowStudentMessaging: v })} />
              </Card>

              <Card className="gap-2">
                <Heading className="text-[15px]">Notifications</Heading>
                <Toggle label="Send emails" value={s.notifications.emailEnabled} onChange={(v) => update("notifications", { emailEnabled: v })} />
                <Toggle label="Send push notifications" value={s.notifications.pushEnabled} onChange={(v) => update("notifications", { pushEnabled: v })} />
                <Stepper label="Deadline reminder" unit="h" min={1} max={168} value={s.notifications.deadlineReminderHours} onChange={(v) => update("notifications", { deadlineReminderHours: v })} />
                <Stepper label="Class reminder" unit="min" min={5} max={1440} step={5} value={s.notifications.classReminderMinutes} onChange={(v) => update("notifications", { classReminderMinutes: v })} />
              </Card>

              <Card className="gap-2">
                <Heading className="text-[15px]">Attendance</Heading>
                <Toggle label="Late counts as present" value={s.attendance.lateCountsAsPresent} onChange={(v) => update("attendance", { lateCountsAsPresent: v })} />
                <Toggle label="Leave excused absences out" hint="Excused classes do not lower the attendance rate" value={s.attendance.excludeExcused} onChange={(v) => update("attendance", { excludeExcused: v })} />
                <Stepper label="Minimum attendance" unit="%" min={0} max={100} step={5} value={s.attendance.minimumPercentage} onChange={(v) => update("attendance", { minimumPercentage: v })} />
              </Card>

              <Card className="gap-2">
                <Heading className="text-[15px]">Security</Heading>
                <Stepper label="Failed sign-ins before lock" unit="" min={3} max={20} value={s.security.maxFailedLogins} onChange={(v) => update("security", { maxFailedLogins: v })} />
                <Stepper label="Lock for" unit="min" min={1} max={1440} step={5} value={s.security.lockMinutes} onChange={(v) => update("security", { lockMinutes: v })} />
                <Stepper label="Stay signed in for" unit="days" min={1} max={90} value={s.security.sessionDays} onChange={(v) => update("security", { sessionDays: v })} />
              </Card>

              <Muted className="text-center">Institution details and the grading scale are edited in the web app.</Muted>
            </View>
          );
        }}
      </QueryView>
    </Screen>
  );
}
