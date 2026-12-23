import { Redirect, Stack, Tabs } from "expo-router";
import type { LucideIcon } from "lucide-react-native";
import type { Role } from "@learnova/shared-types";
import { colors } from "@learnova/design-tokens";
import { useAuth } from "@/lib/auth";
import { homeFor } from "@/lib/session";

/**
 * Keeps each role inside its own screens. The API enforces every permission;
 * this only stops the app from showing a screen meant for another role.
 */
export function RoleStack({ role }: { role: Role }) {
  const user = useAuth((s) => s.user);
  if (!user) return <Redirect href="/login" />;
  if (user.role !== role) return <Redirect href={homeFor(user.role)} />;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />;
}

export function RoleTabs({ tabs }: { tabs: { name: string; title: string; icon: LucideIcon }[] }) {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.line },
        tabBarLabelStyle: { fontFamily: "Inter_500Medium", fontSize: 11 },
      }}
    >
      {tabs.map(({ name, title, icon: Icon }) => (
        <Tabs.Screen key={name} name={name} options={{ title, tabBarAccessibilityLabel: title, tabBarIcon: ({ color, size }) => <Icon color={color} size={size - 2} /> }} />
      ))}
    </Tabs>
  );
}
