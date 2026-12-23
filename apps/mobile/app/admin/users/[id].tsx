import { Alert, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ROLE_LABELS, USER_STATUS_LABELS } from "@learnova/constants";
import type { ManagedUser, UserStatus } from "@learnova/shared-types";
import { tones } from "@learnova/design-tokens";
import { QueryView, Screen } from "@/components/screen";
import { Avatar, Badge, Body, Button, Card, Heading, Muted } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useMe } from "@/lib/session";
import { userStatusTone } from "@/lib/status";

/**
 * Account status for one person. Roles are fixed when an account is created
 * and cannot be changed here (the API refuses role changes).
 */
export default function AdminUserDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  const user = useQuery({ queryKey: ["users", id], queryFn: () => api.users.get(id) });
  return (
    <Screen title="Account" back onRefresh={() => void user.refetch()} refreshing={user.isRefetching}>
      <QueryView query={user}>{(u) => <Account u={u} self={u.id === me.id} zone={me.timezone} />}</QueryView>
    </Screen>
  );
}

function Account({ u, self, zone }: { u: ManagedUser; self: boolean; zone: string }) {
  const qc = useQueryClient();
  const tone = userStatusTone[u.status];
  const refresh = () => {
    for (const key of ["users", "students", "teachers", "dashboard"]) void qc.invalidateQueries({ queryKey: [key] });
  };
  const setStatus = useMutation({
    mutationFn: (status: Exclude<UserStatus, "INVITED">) => api.users.setStatus(u.id, status),
    onSuccess: refresh,
    onError: (e) => Alert.alert("Status not changed", errorMessage(e)),
  });
  const resend = useMutation({
    mutationFn: () => api.users.resendInvitation(u.id),
    onSuccess: (r) => Alert.alert("Invitation sent", r.message),
    onError: (e) => Alert.alert("Invitation not sent", errorMessage(e)),
  });
  const reset = useMutation({
    mutationFn: () => api.users.resetAccess(u.id),
    onSuccess: (r) => Alert.alert("Access reset", r.message),
    onError: (e) => Alert.alert("Access not reset", errorMessage(e)),
  });

  const confirm = (title: string, message: string, action: () => void) =>
    Alert.alert(title, message, [
      { text: "Cancel", style: "cancel" },
      { text: "Confirm", style: "destructive", onPress: action },
    ]);

  return (
    <View className="gap-4">
      <Card className="items-center gap-2 py-6">
        <Avatar name={u.fullName} url={u.avatarUrl} size={72} />
        <Heading className="text-[18px]">{u.fullName}</Heading>
        <Muted>{u.email ?? ""}</Muted>
        <View className="flex-row gap-2">
          <Badge label={ROLE_LABELS[u.role]} fg={tones.primary.fg} bg={tones.primary.bg} />
          <Badge label={USER_STATUS_LABELS[u.status]} fg={tone.fg} bg={tone.bg} />
        </View>
      </Card>

      <Card className="gap-2.5">
        {u.identifier ? <Line label="ID" value={u.identifier} /> : null}
        <Line label="Phone" value={u.phone ?? "Not added"} />
        <Line label="Joined" value={formatDate(u.createdAt, zone)} />
        <Line label="Last sign-in" value={u.lastLoginAt ? formatDate(u.lastLoginAt, zone) : "Never"} />
      </Card>

      {self ? (
        <Muted className="text-center">You cannot change the status of your own account.</Muted>
      ) : (
        <View className="gap-3">
          {u.status === "INVITED" ? (
            <Button variant="ghost" onPress={() => resend.mutate()} loading={resend.isPending}>
              Resend invitation
            </Button>
          ) : null}
          {u.status !== "ACTIVE" && u.status !== "INVITED" ? (
            <Button onPress={() => setStatus.mutate("ACTIVE")} loading={setStatus.isPending && setStatus.variables === "ACTIVE"}>
              Reactivate account
            </Button>
          ) : null}
          {u.status === "ACTIVE" ? (
            <>
              <Button variant="secondary" onPress={() => confirm("Reset access?", "They will be signed out everywhere and emailed a link to set a new password.", () => reset.mutate())} loading={reset.isPending}>
                Reset access
              </Button>
              <Button variant="secondary" onPress={() => confirm("Deactivate account?", "They will not be able to sign in until reactivated.", () => setStatus.mutate("INACTIVE"))} loading={setStatus.isPending && setStatus.variables === "INACTIVE"}>
                Deactivate
              </Button>
              <Button variant="danger" onPress={() => confirm("Suspend account?", "They will be signed out on every device.", () => setStatus.mutate("SUSPENDED"))} loading={setStatus.isPending && setStatus.variables === "SUSPENDED"}>
                Suspend
              </Button>
            </>
          ) : null}
        </View>
      )}
    </View>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row justify-between gap-4">
      <Muted className="text-[13px]">{label}</Muted>
      <Body className="flex-1 text-right font-medium text-ink">{value}</Body>
    </View>
  );
}
