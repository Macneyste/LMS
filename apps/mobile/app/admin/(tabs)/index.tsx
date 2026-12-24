import { Text, View } from "react-native";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { BarChart3, BookOpen, CalendarCheck, CalendarDays, GraduationCap, Settings, UserRoundCheck, Users } from "lucide-react-native";
import { colors, tones } from "@learnova/design-tokens";
import { BarChart } from "@/components/bar-chart";
import { CourseIcon } from "@/components/icons";
import { HomeActions } from "@/components/home-actions";
import { QueryView, Screen } from "@/components/screen";
import { Shortcuts } from "@/components/shortcuts";
import { Body, Card, Empty, IconTile, Muted, ProgressBar, Row, SectionHeader, StatTile } from "@/components/ui";
import { api } from "@/lib/api";
import { formatShortDate, greetingFor, humanize, toneOf } from "@/lib/format";
import { useMe } from "@/lib/session";

const shortcuts = [
  { href: "/admin/enrollments", label: "Enrollments", icon: UserRoundCheck, tone: tones.success },
  { href: "/admin/reports", label: "Reports", icon: BarChart3, tone: tones.primary },
  { href: "/admin/calendar", label: "Calendar", icon: CalendarDays, tone: tones.info },
  { href: "/admin/settings", label: "Settings", icon: Settings, tone: tones.warning },
] as const;

export default function AdminHome() {
  const me = useMe();
  const dashboard = useQuery({ queryKey: ["dashboard", "admin"], queryFn: api.dashboard.admin });

  return (
    <Screen onRefresh={() => void dashboard.refetch()} refreshing={dashboard.isRefetching}>
      <View className="mb-5 mt-2 flex-row items-center justify-between">
        <View className="flex-1">
          <Muted className="text-[13px]">{`${greetingFor(me.timezone)},`}</Muted>
          <Text className="font-bold text-[22px] text-ink">{me.firstName}</Text>
        </View>
        <HomeActions segment="admin" unreadNotifications={dashboard.data?.unreadNotifications} />
      </View>

      <QueryView query={dashboard}>
        {(d) => (
          <>
            <View className="gap-3">
              <View className="flex-row gap-3">
                <StatTile label="Students" value={String(d.stats.students)} hint={`${d.stats.invited} invited`} bg={tones.primary.bg} icon={<GraduationCap color={tones.primary.fg} size={20} />} />
                <StatTile label="Teachers" value={String(d.stats.teachers)} hint="Active staff" bg={tones.info.bg} icon={<Users color={tones.info.fg} size={20} />} />
              </View>
              <View className="flex-row gap-3">
                <StatTile label="Courses" value={String(d.stats.activeCourses)} hint={`${d.stats.draftCourses} drafts`} bg={tones.warning.bg} icon={<BookOpen color={tones.warning.fg} size={20} />} />
                <StatTile label="Enrollments" value={String(d.stats.activeEnrollments)} hint="Active" bg={tones.success.bg} icon={<UserRoundCheck color={tones.success.fg} size={20} />} />
              </View>
              <Card className="flex-row items-center gap-3">
                <IconTile bg={tones.success.bg}>
                  <CalendarCheck color={tones.success.fg} size={20} />
                </IconTile>
                <View className="flex-1">
                  <Muted>Attendance this term</Muted>
                  <Text className="font-bold text-[18px] text-ink">{d.attendance.rate == null ? "—" : `${d.attendance.rate}%`}</Text>
                </View>
                <Muted>{`${d.stats.classesToday} classes today · ${d.stats.liveNow} live`}</Muted>
              </Card>
            </View>

            <Shortcuts items={shortcuts} />

            <SectionHeader title="New enrollments" action="Manage" onAction={() => router.push("/admin/enrollments")} />
            <Card>
              <BarChart data={d.enrollmentTrend.map((m) => ({ label: m.label, value: m.count }))} max={Math.max(1, ...d.enrollmentTrend.map((m) => m.count))} color={colors.info} />
            </Card>

            <SectionHeader title="Top courses" action="All courses" onAction={() => router.push("/admin/courses")} />
            {d.topCourses.length === 0 ? (
              <Empty title="No courses yet" />
            ) : (
              <View className="gap-3">
                {d.topCourses.map((c) => {
                  const tone = toneOf(c.color);
                  return (
                    <Row key={c.id} onPress={() => router.push(`/admin/courses/${c.id}`)} accessibilityLabel={c.title}>
                      <IconTile bg={tone.bg} size={40}>
                        <CourseIcon icon={c.icon} color={tone.fg} size={18} />
                      </IconTile>
                      <View className="flex-1 gap-1">
                        <View className="flex-row justify-between gap-2">
                          <Body numberOfLines={1} className="flex-1 font-medium text-ink">
                            {c.title}
                          </Body>
                          <Body className="font-semibold text-ink">{`${c.averageProgress}%`}</Body>
                        </View>
                        <ProgressBar value={c.averageProgress} color={tone.fg} track={tone.bg} />
                        <Muted>{`${c.code} · ${c.students} students`}</Muted>
                      </View>
                    </Row>
                  );
                })}
              </View>
            )}

            <SectionHeader title="Recent activity" />
            {d.recentActivity.length === 0 ? (
              <Empty title="No activity yet" />
            ) : (
              <Card className="gap-3">
                {d.recentActivity.slice(0, 8).map((a) => (
                  <View key={a.id} className="flex-row gap-3">
                    <View className="mt-1.5 h-2 w-2 rounded-full bg-primary" />
                    <View className="flex-1">
                      <Body className="text-ink">{`${a.actor} · ${humanize(a.action.replace(/\./g, " "))}`}</Body>
                      <Muted>{`${humanize(a.entityType)} · ${formatShortDate(a.createdAt, me.timezone)}`}</Muted>
                    </View>
                  </View>
                ))}
              </Card>
            )}
          </>
        )}
      </QueryView>
    </Screen>
  );
}
