import type { ReactNode } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import type { UseQueryResult } from "@tanstack/react-query";
import { colors } from "@learnova/design-tokens";
import { errorMessage } from "@/lib/api";
import { ErrorState, Loading } from "./ui";

/** A page: safe-area aware, with an optional back button and pull-to-refresh. */
export function Screen({
  title,
  subtitle,
  back,
  right,
  children,
  onRefresh,
  refreshing = false,
  scroll = true,
}: {
  title?: string;
  subtitle?: string;
  back?: boolean;
  right?: ReactNode;
  children: ReactNode;
  onRefresh?: () => void;
  refreshing?: boolean;
  scroll?: boolean;
}) {
  const header =
    title || back ? (
      <View className="flex-row items-center gap-3 px-5 pb-2 pt-2">
        {back ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
            className="h-11 w-11 items-center justify-center rounded-[14px] border border-line bg-card"
          >
            <ChevronLeft color={colors.ink} size={22} />
          </Pressable>
        ) : null}
        <View className="flex-1">
          {title ? (
            <Text accessibilityRole="header" numberOfLines={1} className="font-bold text-[20px] text-ink">
              {title}
            </Text>
          ) : null}
          {subtitle ? (
            <Text numberOfLines={1} className="font-sans text-[13px] text-muted">
              {subtitle}
            </Text>
          ) : null}
        </View>
        {right}
      </View>
    ) : null;

  return (
    <SafeAreaView edges={["top", "left", "right"]} className="flex-1 bg-background">
      {header}
      {scroll ? (
        <ScrollView
          contentContainerClassName="px-5 pb-10 pt-2"
          keyboardShouldPersistTaps="handled"
          refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} /> : undefined}
        >
          {children}
        </ScrollView>
      ) : (
        <View className="flex-1 px-5 pt-2">{children}</View>
      )}
    </SafeAreaView>
  );
}

/** Loading, error and data states for one query. */
export function QueryView<T>({ query, children }: { query: UseQueryResult<T>; children: (data: T) => ReactNode }) {
  if (query.isPending) return <Loading />;
  if (query.isError) return <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />;
  return <>{children(query.data)}</>;
}
