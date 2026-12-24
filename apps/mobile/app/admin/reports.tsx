import { useState } from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react-native";
import type { ReportData } from "@learnova/shared-types";
import { colors } from "@learnova/design-tokens";
import { QueryView, Screen } from "@/components/screen";
import { Body, Button, Card, Empty, Heading, Muted } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { formatShortDate, humanize } from "@/lib/format";
import { REPORTS, shareReport, type ExportFormat, type ReportKind } from "@/lib/reports";
import { useZone } from "@/lib/session";

const SHOWN = 50;

function display(value: string | number | null | undefined, type: ReportData["columns"][number]["type"], zone: string) {
  if (value == null || value === "") return "—";
  if (type === "percent") return `${typeof value === "number" ? Math.round(value * 10) / 10 : value}%`;
  if (type === "date" && typeof value === "string") return formatShortDate(value, zone);
  return String(value);
}

/** Reports built from live records: attendance, grades, progress and more. Exports go to the share sheet. */
export default function AdminReports() {
  const zone = useZone();
  const [kind, setKind] = useState<ReportKind>("attendance");
  const report = useQuery({ queryKey: ["reports", kind], queryFn: () => api.reports.get(kind) });
  const exporter = useMutation({
    mutationFn: (format: ExportFormat) => shareReport(kind, format),
    onError: (e) => Alert.alert("Export failed", errorMessage(e)),
  });

  const chooseFormat = () =>
    Alert.alert("Export report", "Choose a file type.", [
      { text: "PDF", onPress: () => exporter.mutate("pdf") },
      { text: "Excel", onPress: () => exporter.mutate("xlsx") },
      { text: "CSV", onPress: () => exporter.mutate("csv") },
      { text: "Cancel", style: "cancel" },
    ]);

  return (
    <Screen title="Reports" back onRefresh={() => void report.refetch()} refreshing={report.isRefetching}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2 pb-1" accessibilityRole="tablist">
        {REPORTS.map((r) => {
          const active = r.kind === kind;
          return (
            <Pressable
              key={r.kind}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => setKind(r.kind)}
              className={`h-10 justify-center rounded-full border px-4 ${active ? "border-primary bg-primary" : "border-line bg-card"}`}
            >
              <Text className={`font-semibold text-[13px] ${active ? "text-white" : "text-ink-soft"}`}>{r.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View className="mt-4">
        <QueryView query={report}>
          {(r) => {
            const [first, ...rest] = r.columns;
            const summary = Object.entries(r.summary).filter(([, v]) => v != null);
            return (
              <View className="gap-3">
                <Card className="gap-2">
                  <Heading className="text-[16px]">{r.title}</Heading>
                  <Muted>{`${r.rows.length} rows · Generated ${formatShortDate(r.generatedAt, zone)}`}</Muted>
                  {summary.length ? (
                    <View className="mt-1 flex-row flex-wrap gap-2">
                      {summary.map(([key, value]) => (
                        <View key={key} className="rounded-[12px] bg-background px-3 py-2">
                          <Muted className="text-[11px]">{humanize(key)}</Muted>
                          <Text className="font-bold text-[15px] text-ink">{typeof value === "number" ? Math.round(value * 10) / 10 : value}</Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                  <Button variant="secondary" icon={<Download color={colors.ink} size={18} />} onPress={chooseFormat} loading={exporter.isPending} disabled={r.rows.length === 0}>
                    Export
                  </Button>
                </Card>

                {r.rows.length === 0 || !first ? (
                  <Empty title="No data yet" message="This report fills in as records are added." />
                ) : (
                  <>
                    {r.rows.slice(0, SHOWN).map((row, i) => (
                      <Card key={i} className="gap-1">
                        <Body className="font-semibold text-ink">{display(row[first.key], first.type, zone)}</Body>
                        {rest.map((c) => (
                          <View key={c.key} className="flex-row justify-between gap-3">
                            <Muted>{c.label}</Muted>
                            <Text className="flex-shrink text-right font-medium text-[13px] text-ink">{display(row[c.key], c.type, zone)}</Text>
                          </View>
                        ))}
                      </Card>
                    ))}
                    {r.rows.length > SHOWN ? <Muted className="text-center">{`Showing ${SHOWN} of ${r.rows.length} rows. Export the report to see them all.`}</Muted> : null}
                  </>
                )}
              </View>
            );
          }}
        </QueryView>
      </View>
    </Screen>
  );
}
