import { Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { colors, tones } from "@learnova/design-tokens";
import { Ring } from "@/components/ring";
import { QueryView, Screen } from "@/components/screen";
import { Badge, Body, Card, Empty, Heading, Muted, ProgressBar, SectionHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { formatDate, formatTime, humanize, toneOf } from "@/lib/format";
import { useMe } from "@/lib/session";

const statusTone: Record<string, { fg: string; bg: string }> = {
  PRESENT: tones.success,
  LATE: tones.warning,
  ABSENT: tones.danger,
  EXCUSED: tones.info,
};

/** Read-only for students: records are taken by teachers. */
export default function AttendanceScreen() {
  const me = useMe();
  const summary = useQuery({ queryKey: ["attendance", "summary"], queryFn: () => api.attendance.summary() });
  const records = useQuery({ queryKey: ["attendance", "records"], queryFn: () => api.attendance.list({ pageSize: 20 }) });

  return (
    <Screen title="Attendance" back onRefresh={() => void Promise.all([summary.refetch(), records.refetch()])} refreshing={summary.isRefetching}>
      <QueryView query={summary}>
        {(s) => {
          const below = s.rate != null && s.rate < s.minimumPercentage;
          return (
            <>
              <Card className="items-center gap-4 py-6">
                <Ring value={s.rate} size={150} stroke={14} color={below ? colors.danger : colors.success} track={below ? colors.dangerLight : colors.successLight} label="Attendance rate">
                  <Text className="font-extrabold text-[30px] text-ink">{s.rate == null ? "—" : `${s.rate}%`}</Text>
                  <Muted>Attended</Muted>
                </Ring>
                <Muted className="text-center">
                  {below ? `Below the required ${s.minimumPercentage}%. Late arrivals count as attended; excused absences are not counted.` : `Minimum required: ${s.minimumPercentage}%. Late arrivals count as attended.`}
                </Muted>
                <View className="w-full flex-row justify-between">
                  {(
                    [
                      ["Present", s.present, tones.success],
                      ["Late", s.late, tones.warning],
                      ["Absent", s.absent, tones.danger],
                      ["Excused", s.excused, tones.info],
                    ] as const
                  ).map(([label, value, tone]) => (
                    <View key={label} className="items-center gap-1">
                      <Text className="font-bold text-[20px]" style={{ color: tone.fg }}>
                        {value}
                      </Text>
                      <Muted>{label}</Muted>
                    </View>
                  ))}
                </View>
              </Card>

              <SectionHeader title="By course" />
              {s.courses.length === 0 ? (
                <Empty title="No classes recorded yet" />
              ) : (
                <Card className="gap-4">
                  {s.courses.map((c) => {
                    const tone = toneOf(c.course.color);
                    return (
                      <View key={c.course.id} className="gap-1.5">
                        <View className="flex-row justify-between gap-3">
                          <Body className="flex-1 font-medium text-ink">{c.course.title}</Body>
                          <Body className="font-semibold text-ink">{c.rate == null ? "—" : `${c.rate}%`}</Body>
                        </View>
                        <ProgressBar value={c.rate} color={tone.fg} track={tone.bg} />
                        <Muted>{`${c.present + c.late} of ${c.total - c.excused} classes attended`}</Muted>
                      </View>
                    );
                  })}
                </Card>
              )}
            </>
          );
        }}
      </QueryView>

      <SectionHeader title="Recent classes" />
      <QueryView query={records}>
        {({ data }) =>
          data.length === 0 ? (
            <Empty title="No records yet" />
          ) : (
            <View className="gap-2">
              {data.map((r) => {
                const tone = statusTone[r.status] ?? tones.primary;
                return (
                  <Card key={r.id} className="flex-row items-center gap-3 p-3.5">
                    <View className="flex-1">
                      <Heading className="text-[14px]">{r.liveClass.title}</Heading>
                      <Muted>{`${r.course.code} · ${formatDate(r.liveClass.startTime, me.timezone)}, ${formatTime(r.liveClass.startTime, me.timezone)}`}</Muted>
                    </View>
                    <Badge label={humanize(r.status)} fg={tone.fg} bg={tone.bg} />
                  </Card>
                );
              })}
            </View>
          )
        }
      </QueryView>
    </Screen>
  );
}
