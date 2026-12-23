import type { ReactNode } from "react";
import { ActivityIndicator, Image, Pressable, Text, TextInput, View, type TextInputProps, type ViewProps } from "react-native";
import { colors, nativeShadows, touchTarget } from "@learnova/design-tokens";
import { clampPercent, initials } from "@/lib/format";
import type { FormStatus } from "@/lib/forms";

const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

export function Card({ className, style, ...props }: ViewProps & { className?: string }) {
  return <View className={cx("rounded-card border border-line bg-card p-4", className)} style={[nativeShadows.card, style]} {...props} />;
}

export function Title({ children, className }: { children: ReactNode; className?: string }) {
  return <Text className={cx("font-bold text-[20px] text-ink", className)}>{children}</Text>;
}

export function Heading({ children, className }: { children: ReactNode; className?: string }) {
  return <Text className={cx("font-semibold text-[16px] text-ink", className)}>{children}</Text>;
}

export function Body({ children, className, numberOfLines }: { children: ReactNode; className?: string; numberOfLines?: number }) {
  return (
    <Text numberOfLines={numberOfLines} className={cx("font-sans text-[14px] text-ink-soft", className)}>
      {children}
    </Text>
  );
}

export function Muted({ children, className, numberOfLines }: { children: ReactNode; className?: string; numberOfLines?: number }) {
  return (
    <Text numberOfLines={numberOfLines} className={cx("font-sans text-[12px] text-muted", className)}>
      {children}
    </Text>
  );
}

type Variant = "primary" | "secondary" | "ghost" | "danger";

const variants: Record<Variant, { box: string; text: string; spinner: string }> = {
  primary: { box: "bg-primary", text: "text-white", spinner: colors.white },
  secondary: { box: "border border-line-strong bg-card", text: "text-ink", spinner: colors.primary },
  ghost: { box: "bg-primary-light", text: "text-primary", spinner: colors.primary },
  danger: { box: "bg-danger-light", text: "text-danger-600", spinner: colors.danger600 },
};

export function Button({
  children,
  onPress,
  variant = "primary",
  loading,
  disabled,
  icon,
  className,
  accessibilityLabel,
}: {
  children: ReactNode;
  onPress?: () => void;
  variant?: Variant;
  loading?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  className?: string;
  accessibilityLabel?: string;
}) {
  const v = variants[variant];
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: off, busy: loading }}
      disabled={off}
      onPress={onPress}
      style={{ minHeight: touchTarget }}
      className={cx("flex-row items-center justify-center gap-2 rounded-control px-4", v.box, off && "opacity-60", className)}
    >
      {loading ? <ActivityIndicator color={v.spinner} /> : icon}
      <Text className={cx("font-semibold text-[15px]", v.text)}>{children}</Text>
    </Pressable>
  );
}

export function Input({ label, error, className, multiline, ...props }: TextInputProps & { label: string; error?: string; className?: string }) {
  return (
    <View className={cx("gap-1.5", className)}>
      <Text className="font-medium text-[13px] text-ink-soft">{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.mutedLight}
        multiline={multiline}
        textAlignVertical={multiline ? "top" : "center"}
        className={cx(
          "rounded-control border bg-card px-3.5 font-sans text-[15px] text-ink",
          multiline ? "min-h-[110px] py-3" : "h-12",
          error ? "border-danger" : "border-line-strong",
        )}
        {...props}
      />
      {error ? <Text className="font-medium text-[12px] text-danger-600">{error}</Text> : null}
    </View>
  );
}

export function Banner({ state }: { state: FormStatus | null | undefined }) {
  if (!state?.message) return null;
  return (
    <View accessible accessibilityRole="alert" className={cx("rounded-control px-3.5 py-3", state.ok ? "bg-success-light" : "bg-danger-light")}>
      <Text className={cx("font-medium text-[13px]", state.ok ? "text-success-600" : "text-danger-600")}>{state.message}</Text>
    </View>
  );
}

export function Badge({ label, fg, bg }: { label: string; fg: string; bg: string }) {
  return (
    <View className="self-start rounded-full px-2.5 py-1" style={{ backgroundColor: bg }}>
      <Text className="font-semibold text-[11px]" style={{ color: fg }}>
        {label}
      </Text>
    </View>
  );
}

export function ProgressBar({ value, color = colors.primary, track = colors.line, height = 6 }: { value: number | null | undefined; color?: string; track?: string; height?: number }) {
  const pct = clampPercent(value);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: pct }}
      className="w-full overflow-hidden rounded-full"
      style={{ height, backgroundColor: track }}
    >
      <View className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: color }} />
    </View>
  );
}

export function Avatar({ name, url, size = 40 }: { name: string | null | undefined; url?: string | null; size?: number }) {
  if (url) return <Image source={{ uri: url }} accessibilityLabel={name ?? "Avatar"} style={{ width: size, height: size, borderRadius: size / 2 }} />;
  return (
    <View className="items-center justify-center bg-primary-light" style={{ width: size, height: size, borderRadius: size / 2 }}>
      <Text className="font-bold text-primary" style={{ fontSize: size * 0.36 }}>
        {initials(name)}
      </Text>
    </View>
  );
}

export function IconTile({ children, bg, size = 44 }: { children: ReactNode; bg: string; size?: number }) {
  return (
    <View className="items-center justify-center rounded-[14px]" style={{ width: size, height: size, backgroundColor: bg }}>
      {children}
    </View>
  );
}

export function StatTile({ label, value, hint, icon, bg }: { label: string; value: string; hint?: string; icon: ReactNode; bg: string }) {
  return (
    <Card className="flex-1 flex-row items-center gap-3 p-3.5">
      <IconTile bg={bg} size={40}>
        {icon}
      </IconTile>
      <View className="flex-1">
        <Muted numberOfLines={1}>{label}</Muted>
        <Text className="font-bold text-[18px] text-ink">{value}</Text>
        {hint ? <Muted numberOfLines={1}>{hint}</Muted> : null}
      </View>
    </Card>
  );
}

export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View className="mb-3 mt-6 flex-row items-center justify-between">
      <Heading>{title}</Heading>
      {action && onAction ? (
        <Pressable accessibilityRole="link" onPress={onAction} hitSlop={10}>
          <Text className="font-semibold text-[13px] text-primary">{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Empty({ title, message, icon }: { title: string; message?: string; icon?: ReactNode }) {
  return (
    <View className="items-center gap-2 rounded-card border border-dashed border-line-strong bg-card px-6 py-8">
      {icon}
      <Heading className="text-center text-[15px]">{title}</Heading>
      {message ? <Muted className="text-center">{message}</Muted> : null}
    </View>
  );
}

export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <View accessibilityLabel={label} className="items-center justify-center py-16">
      <ActivityIndicator color={colors.primary} size="large" />
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Card className="items-center gap-3 py-8">
      <Heading>This could not be loaded</Heading>
      <Muted className="text-center">{message}</Muted>
      {onRetry ? (
        <Button variant="ghost" onPress={onRetry}>
          Try again
        </Button>
      ) : null}
    </Card>
  );
}

/** Pill tabs; the selected one uses the purple background like the web app. */
export function Segments<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string; count?: number }[]; onChange: (v: T) => void }) {
  return (
    <View accessibilityRole="tablist" className="flex-row gap-1 rounded-[14px] border border-line bg-card p-1">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(o.value)}
            className={cx("h-9 flex-1 flex-row items-center justify-center gap-1 rounded-[10px]", active && "bg-primary")}
          >
            <Text numberOfLines={1} className={cx("font-semibold text-[13px]", active ? "text-white" : "text-muted")}>
              {o.label}
            </Text>
            {o.count != null ? <Text className={cx("font-semibold text-[11px]", active ? "text-white" : "text-primary")}>{o.count}</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

export function Row({ children, onPress, className, accessibilityLabel }: { children: ReactNode; onPress?: () => void; className?: string; accessibilityLabel?: string }) {
  if (!onPress) return <Card className={cx("flex-row items-center gap-3", className)}>{children}</Card>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress}>
      <Card className={cx("flex-row items-center gap-3", className)}>{children}</Card>
    </Pressable>
  );
}
