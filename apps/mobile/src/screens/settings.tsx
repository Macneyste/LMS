import { Switch, View } from "react-native";
import { router } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, SlidersHorizontal } from "lucide-react-native";
import { NOTIFICATION_TYPE_LABELS, type NotificationType } from "@learnova/constants";
import { colors } from "@learnova/design-tokens";
import { QueryView, Screen } from "@/components/screen";
import { Banner, Body, Card, Heading, Muted, Row, Segments } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { useMe } from "@/lib/session";

interface Preference {
  type: NotificationType;
  inApp: boolean;
  email: boolean;
  push: boolean;
}

interface UserSettings {
  profileVisibility: "PUBLIC" | "COURSE" | "PRIVATE";
  showEmail: boolean;
  showOnlineStatus: boolean;
  studyReminders: boolean;
  weeklyDigest: boolean;
  notificationPreferences: Preference[];
}

const KEY = ["settings", "me"] as const;

const VISIBILITY = {
  COURSE: { label: "My courses", hint: "People in your courses can see your profile." },
  PUBLIC: { label: "Everyone", hint: "Everyone at the institution can see your profile." },
  PRIVATE: { label: "Staff only", hint: "Only your teachers and administrators can see your profile." },
} as const;

function Toggle({ label, hint, value, onChange, disabled }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <View className="flex-row items-center gap-3 py-1">
      <View className="flex-1">
        <Body className="font-medium text-ink">{label}</Body>
        {hint ? <Muted>{hint}</Muted> : null}
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        trackColor={{ true: colors.primary, false: colors.line }}
        thumbColor="#ffffff"
      />
    </View>
  );
}

/** Personal settings for every role: notifications, reminders and privacy. Saved as each switch changes. */
export function SettingsScreen() {
  const me = useMe();
  const qc = useQueryClient();
  const settings = useQuery({ queryKey: KEY, queryFn: () => api.settings.get() as Promise<unknown> as Promise<UserSettings> });
  const save = useMutation({
    mutationFn: (patch: Partial<UserSettings>) => api.settings.update(patch) as Promise<unknown> as Promise<UserSettings>,
    onMutate: async (patch) => {
      await qc.cancelQueries({ queryKey: KEY });
      const previous = qc.getQueryData<UserSettings>(KEY);
      if (previous) qc.setQueryData<UserSettings>(KEY, { ...previous, ...patch });
      return { previous };
    },
    onError: (_e, _patch, context) => {
      if (context?.previous) qc.setQueryData(KEY, context.previous);
    },
    onSuccess: (data) => qc.setQueryData(KEY, data),
  });

  return (
    <Screen title="Settings" back onRefresh={() => void settings.refetch()} refreshing={settings.isRefetching}>
      <QueryView query={settings}>
        {(s) => {
          const setPref = (type: NotificationType, channel: "inApp" | "email" | "push", value: boolean) =>
            save.mutate({ notificationPreferences: s.notificationPreferences.map((p) => (p.type === type ? { ...p, [channel]: value } : p)) });
          return (
            <View className="gap-4">
              <Banner state={save.isError ? { ok: false, message: errorMessage(save.error, "Your change was not saved. Please try again.") } : null} />

              {me.role === "ADMIN" ? (
                <Row onPress={() => router.push("/admin/platform-settings")} accessibilityLabel="Platform settings">
                  <SlidersHorizontal color={colors.primary} size={20} />
                  <View className="flex-1">
                    <Body className="font-medium text-ink">Platform settings</Body>
                    <Muted>Messaging, reminders, attendance and security for everyone</Muted>
                  </View>
                  <ChevronRight color={colors.muted} size={18} />
                </Row>
              ) : null}

              <Card className="gap-2">
                <Heading className="text-[15px]">Reminders</Heading>
                {me.role === "STUDENT" ? <Toggle label="Study reminders" hint="Before planned study sessions and goals" value={s.studyReminders} onChange={(v) => save.mutate({ studyReminders: v })} /> : null}
                <Toggle label="Weekly summary email" hint="Your week's classes, deadlines and grades" value={s.weeklyDigest} onChange={(v) => save.mutate({ weeklyDigest: v })} />
              </Card>

              <Card className="gap-3">
                <Heading className="text-[15px]">Notifications</Heading>
                <Muted>Choose how each kind of update reaches you.</Muted>
                {s.notificationPreferences.map((p) => (
                  <View key={p.type} className="gap-1 border-t border-line pt-3">
                    <Body className="font-semibold text-ink">{NOTIFICATION_TYPE_LABELS[p.type]}</Body>
                    <Toggle label={`${NOTIFICATION_TYPE_LABELS[p.type]}: in the app`} value={p.inApp} onChange={(v) => setPref(p.type, "inApp", v)} />
                    <Toggle label={`${NOTIFICATION_TYPE_LABELS[p.type]}: email`} value={p.email} onChange={(v) => setPref(p.type, "email", v)} />
                    <Toggle label={`${NOTIFICATION_TYPE_LABELS[p.type]}: push`} value={p.push} onChange={(v) => setPref(p.type, "push", v)} />
                  </View>
                ))}
              </Card>

              <Card className="gap-3">
                <Heading className="text-[15px]">Privacy</Heading>
                <Body className="font-medium text-ink">Who can see your profile</Body>
                <Segments
                  value={s.profileVisibility}
                  options={(Object.keys(VISIBILITY) as UserSettings["profileVisibility"][]).map((value) => ({ value, label: VISIBILITY[value].label }))}
                  onChange={(v) => save.mutate({ profileVisibility: v })}
                />
                <Muted>{VISIBILITY[s.profileVisibility].hint}</Muted>
                <Toggle label="Show my email address" value={s.showEmail} onChange={(v) => save.mutate({ showEmail: v })} />
                <Toggle label="Show when I'm online" value={s.showOnlineStatus} onChange={(v) => save.mutate({ showOnlineStatus: v })} />
              </Card>
            </View>
          );
        }}
      </QueryView>
    </Screen>
  );
}
