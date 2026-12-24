import { useState } from "react";
import { Controller } from "react-hook-form";
import { Alert, Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { useMutation } from "@tanstack/react-query";
import { Bell, Camera, ChevronRight, HardDriveDownload, LogOut, MessagesSquare, Settings, ShieldCheck } from "lucide-react-native";
import { ROLE_LABELS } from "@learnova/constants";
import { profileUpdateSchema } from "@learnova/validation";
import { colors } from "@learnova/design-tokens";
import { Screen } from "@/components/screen";
import { Avatar, Banner, Body, Button, Card, Heading, Input, Muted, Row } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { err, useApiForm } from "@/lib/forms";
import { useMe, segmentOf } from "@/lib/session";
import { pickImage, takePhoto, uploadFile } from "@/lib/upload";

/** Profile for every role: photo, contact details and sign-out. The role itself is never editable here. */
export function ProfileScreen() {
  const me = useMe();
  const setUser = useAuth((s) => s.setUser);
  const signOut = useAuth((s) => s.signOut);
  const [editing, setEditing] = useState(false);
  const number = me.studentProfile?.studentNumber ?? me.teacherProfile?.teacherNumber ?? me.adminProfile?.adminNumber ?? null;

  const avatar = useMutation({
    mutationFn: async (source: "camera" | "library") => {
      const file = source === "camera" ? await takePhoto({ square: true }) : await pickImage();
      if (!file) return null;
      const ref = await uploadFile(file, "AVATAR");
      return api.profile.setAvatar(ref.id);
    },
    onSuccess: (user) => user && setUser(user),
    onError: (e) => Alert.alert("Photo not updated", errorMessage(e)),
  });

  const confirmSignOut = (everywhere: boolean) =>
    Alert.alert(everywhere ? "Sign out of all devices?" : "Sign out?", everywhere ? "Every device signed in to your account will need to sign in again." : undefined, [
      { text: "Cancel", style: "cancel" },
      { text: "Sign out", style: "destructive", onPress: () => void signOut({ everywhere }) },
    ]);

  return (
    <Screen title="Profile">
      <Card className="items-center gap-2 py-6">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Change profile photo"
          onPress={() =>
            Alert.alert("Profile photo", undefined, [
              { text: "Take photo", onPress: () => avatar.mutate("camera") },
              { text: "Choose from library", onPress: () => avatar.mutate("library") },
              { text: "Cancel", style: "cancel" },
            ])
          }
          disabled={avatar.isPending}
        >
          <Avatar name={me.fullName} url={me.avatarUrl} size={88} />
          <View className="absolute bottom-0 right-0 h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-primary">
            <Camera color="#fff" size={15} />
          </View>
        </Pressable>
        <Heading className="mt-2 text-[18px]">{me.fullName}</Heading>
        <Muted>{me.email}</Muted>
        <View className="mt-1 flex-row gap-2">
          <Text className="rounded-full bg-primary-light px-3 py-1 font-semibold text-[12px] text-primary">{ROLE_LABELS[me.role]}</Text>
          {number ? <Text className="rounded-full bg-background px-3 py-1 font-semibold text-[12px] text-ink-soft">{number}</Text> : null}
        </View>
      </Card>

      <View className="mt-4 gap-3">
        {editing ? (
          <ProfileForm onDone={() => setEditing(false)} />
        ) : (
          <Card className="gap-3">
            <Detail label="First name" value={me.firstName} />
            <Detail label="Last name" value={me.lastName} />
            <Detail label="Phone" value={me.phone ?? "Not added"} />
            <Detail label="Time zone" value={me.timezone} />
            <Button variant="ghost" onPress={() => setEditing(true)}>
              Edit details
            </Button>
          </Card>
        )}

        <Row onPress={() => router.push(`/${segmentOf(me.role)}/messages`)} accessibilityLabel="Messages">
          <MessagesSquare color={colors.primary} size={20} />
          <Body className="flex-1 font-medium text-ink">Messages</Body>
          <ChevronRight color={colors.muted} size={18} />
        </Row>
        {me.role === "STUDENT" ? (
          <Row onPress={() => router.push("/student/downloads")} accessibilityLabel="Downloads">
            <HardDriveDownload color={colors.primary} size={20} />
            <Body className="flex-1 font-medium text-ink">Downloads</Body>
            <ChevronRight color={colors.muted} size={18} />
          </Row>
        ) : null}
        <Row onPress={() => router.push(`/${segmentOf(me.role)}/notifications`)} accessibilityLabel="Notifications">
          <Bell color={colors.primary} size={20} />
          <Body className="flex-1 font-medium text-ink">Notifications</Body>
          <ChevronRight color={colors.muted} size={18} />
        </Row>
        <Row onPress={() => router.push(`/${segmentOf(me.role)}/settings`)} accessibilityLabel="Settings">
          <Settings color={colors.primary} size={20} />
          <Body className="flex-1 font-medium text-ink">Settings</Body>
          <ChevronRight color={colors.muted} size={18} />
        </Row>
        <Row>
          <ShieldCheck color={colors.success600} size={20} />
          <View className="flex-1">
            <Body className="font-medium text-ink">Signed in securely</Body>
            <Muted>Your session is stored in this device&apos;s secure storage.</Muted>
          </View>
        </Row>
        <Button variant="secondary" icon={<LogOut color={colors.ink} size={18} />} onPress={() => confirmSignOut(false)}>
          Sign out
        </Button>
        <Button variant="danger" onPress={() => confirmSignOut(true)}>
          Sign out of all devices
        </Button>
      </View>
    </Screen>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row justify-between gap-4">
      <Muted className="text-[13px]">{label}</Muted>
      <Body className="flex-1 text-right font-medium text-ink">{value}</Body>
    </View>
  );
}

function ProfileForm({ onDone }: { onDone: () => void }) {
  const me = useMe();
  const setUser = useAuth((s) => s.setUser);
  const form = useApiForm(profileUpdateSchema, { defaultValues: { firstName: me.firstName, lastName: me.lastName, phone: me.phone ?? "" } });
  const onSubmit = form.submit(async (values) => {
    setUser(await api.profile.update(values));
    onDone();
  });
  return (
    <Card className="gap-4">
      <Banner state={form.status} />
      {(["firstName", "lastName", "phone"] as const).map((name) => (
        <Controller
          key={name}
          control={form.control}
          name={name}
          render={({ field }) => (
            <Input
              label={name === "firstName" ? "First name" : name === "lastName" ? "Last name" : "Phone"}
              value={(field.value as string | undefined) ?? ""}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={err(form, name)}
              keyboardType={name === "phone" ? "phone-pad" : "default"}
              autoComplete={name === "phone" ? "tel" : name === "firstName" ? "given-name" : "family-name"}
            />
          )}
        />
      ))}
      <View className="flex-row gap-3">
        <Button variant="secondary" className="flex-1" onPress={onDone}>
          Cancel
        </Button>
        <Button className="flex-1" onPress={() => void onSubmit()} loading={form.formState.isSubmitting}>
          Save
        </Button>
      </View>
    </Card>
  );
}
