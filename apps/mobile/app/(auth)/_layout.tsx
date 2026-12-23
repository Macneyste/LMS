import { Redirect, Stack } from "expo-router";
import { colors } from "@learnova/design-tokens";
import { useAuth } from "@/lib/auth";
import { homeFor } from "@/lib/session";

export default function AuthLayout() {
  const user = useAuth((s) => s.user);
  if (user) return <Redirect href={homeFor(user.role)} />;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />;
}
