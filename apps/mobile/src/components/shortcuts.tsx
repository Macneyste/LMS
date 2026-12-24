import { Pressable, View } from "react-native";
import { router } from "expo-router";
import type { LucideIcon } from "lucide-react-native";
import { IconTile, Muted } from "./ui";

export interface Shortcut {
  href: string;
  label: string;
  icon: LucideIcon;
  tone: { fg: string; bg: string };
}

/** The row of round shortcuts under the home screen's figures, as on the student home. */
export function Shortcuts({ items }: { items: readonly Shortcut[] }) {
  return (
    <View className="mt-5 flex-row justify-between">
      {items.map(({ href, label, icon: Icon, tone }) => (
        <Pressable key={href} testID={`shortcut-${label.toLowerCase()}`} accessibilityRole="link" accessibilityLabel={label} onPress={() => router.push(href as never)} className="items-center gap-1.5">
          <IconTile bg={tone.bg} size={52}>
            <Icon color={tone.fg} size={22} />
          </IconTile>
          <Muted className="font-medium text-ink-soft">{label}</Muted>
        </Pressable>
      ))}
    </View>
  );
}
