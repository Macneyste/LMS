import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Award, Bell, BookOpen, CalendarCheck, CalendarDays, Flame, GraduationCap, TrendingUp, Trophy } from "lucide-react-native";
import { colors, tones } from "@learnova/design-tokens";
import { CourseIcon } from "@/components/icons";
import { QueryView, Screen } from "@/components/screen";
import { Badge, Body, Card, Empty, Heading, IconTile, Muted, ProgressBar, Row, SectionHeader, StatTile } from "@/components/ui";
import { api } from "@/lib/api";
import { dueLabel, formatTime, greetingFor, priorityTone, toneOf } from "@/lib/format";
import { useMe } from "@/lib/session";

const shortcuts = [
  { href: "/student/calendar", label: "Calendar", icon: CalendarDays, tone: tones.info },
  { href: "/student/attendance", label: "Attendance", icon: CalendarCheck, tone: tones.success },
  { href: "/student/progress", label: "Progress", icon: TrendingUp, tone: tones.primary },
  { href: "/student/grades", label: "Grades", icon: GraduationCap, tone: tones.warning },
  { href: "/student/achievements", label: "Badges", icon: Trophy, tone: tones.danger },
] as const;

export default function StudentHome() {
  const me = useMe();
  const dashboard = useQuery({ queryKey: ["dashboard", "student"], queryFn: api.dashboard.student });
  const celebration = useQuery({ queryKey: ["achievements", "celebration"], queryFn: api.achievements.celebration });
  const newBadge = celebration.data?.achievement;

  return (
    <Screen onRefresh={() => void Promise.all([dashboard.refetch(), celebration.refetch()])} refreshing={dashboard.isRefetching}>
      <View className="mb-5 mt-2 flex-row items-center justify-between">
        <View className="flex-1">
          <Muted className="text-[13px]">{`${greetingFor(me.timezone)},`}</Muted>
          <Text className="font-bold text-[22px] text-ink">{me.firstName}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Notifications${dashboard.data?.unreadNotifications ? `, ${dashboard.data.unreadNotifications} unread` : ""}`}
          onPress={() => router.push("/student/notifications")}
          className="h-11 w-11 items-center justify-center rounded-[14px] border border-line bg-card"
        >
          <Bell color={colors.ink} size={20} />
          {dashboard.data?.unreadNotifications ? <View className="absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full bg-danger" /> : null}
        </Pressable>
      </View>

      {newBadge ? (
        <Row onPress={() => router.push("/student/celebration")} className="mb-4 border-primary-light bg-primary-50" accessibilityLabel={`New badge earned: ${newBadge.title}`}>
          <IconTile bg={colors.primary}>
            <Award color="#fff" size={22} />
          </IconTile>
          <View className="flex-1">
            <Heading className="text-[14px]">New badge earned!</Heading>
            <Muted>{newBadge.title}</Muted>
          </View>
        </Row>
      ) : null}

      <QueryView query={dashboard}>
        {(d) => (
          <>
            <View className="gap-3">
              <View className="flex-row gap-3">
                <StatTile label="Progress" value={`${d.stats.overallProgress}%`} hint="Overall" bg={tones.primary.bg} icon={<TrendingUp color={tones.primary.fg} size={20} />} />
                <StatTile label="GPA" value={d.stats.gpa == null ? "—" : d.stats.gpa.toFixed(1)} hint={d.stats.gpaLabel} bg={tones.warning.bg} icon={<GraduationCap color={tones.warning.fg} size={20} />} />
              </View>
              <View className="flex-row gap-3">
                <StatTile label="Attendance" value={d.stats.attendanceRate == null ? "—" : `${d.stats.attendanceRate}%`} hint="This term" bg={tones.success.bg} icon={<CalendarCheck color={tones.success.fg} size={20} />} />
                <StatTile label="Streak" value={`${d.stats.currentStreak} days`} hint={`Best ${d.stats.longestStreak}`} bg={tones.danger.bg} icon={<Flame color={tones.danger.fg} size={20} />} />
              </View>
            </View>

            <View className="mt-5 flex-row justify-between">
              {shortcuts.map(({ href, label, icon: Icon, tone }) => (
                <Pressable key={href} testID={`shortcut-${label.toLowerCase()}`} accessibilityRole="link" accessibilityLabel={label} onPress={() => router.push(href)} className="items-center gap-1.5">
                  <IconTile bg={tone.bg} size={52}>
                    <Icon color={tone.fg} size={22} />
                  </IconTile>
                  <Muted className="font-medium text-ink-soft">{label}</Muted>
                </Pressable>
              ))}
            </View>

            <SectionHeader title="Today's Schedule" action="Planner" onAction={() => router.push("/student/planner")} />
            {d.todayClasses.length === 0 ? (
              <Empty title="No classes today" message="Enjoy the free time or plan a study session." />
            ) : (
              <View className="gap-3">
                {d.todayClasses.map((c) => {
                  const tone = toneOf(c.course.color);
                  return (
                    <Card key={c.id} className="flex-row items-center gap-3">
                      <View className="h-12 w-1 rounded-full" style={{ backgroundColor: tone.fg }} />
                      <View className="flex-1">
                        <Muted>{`${formatTime(c.startTime, me.timezone)} – ${formatTime(c.endTime, me.timezone)}`}</Muted>
                        <Heading className="text-[15px]">{c.course.title}</Heading>
                        <Muted>{c.teacherName}</Muted>
                      </View>
                      {c.status === "LIVE" ? <Badge label="Live now" fg={tones.danger.fg} bg={tones.danger.bg} /> : <Badge label="Live class" fg={tones.success.fg} bg={tones.success.bg} />}
                    </Card>
                  );
                })}
              </View>
            )}

            <SectionHeader title="Upcoming Assignments" action="View all" onAction={() => router.push("/student/assignments")} />
            {d.upcomingAssignments.length === 0 ? (
              <Empty title="Nothing due" message="You're up to date with your assignments." />
            ) : (
              <View className="gap-3">
                {d.upcomingAssignments.slice(0, 4).map((a) => {
                  const p = priorityTone[a.priority] ?? priorityTone.MEDIUM;
                  return (
                    <Row key={a.id} onPress={() => router.push(`/student/assignments/${a.id}`)} accessibilityLabel={`${a.title}, ${dueLabel(a.dueDate, me.timezone)}`}>
                      <View className="flex-1 gap-1">
                        <Heading className="text-[14px]">{a.title}</Heading>
                        <Muted>{`${a.course.title} · ${dueLabel(a.dueDate, me.timezone)}`}</Muted>
                        <ProgressBar value={a.progress} color={p.fg} track={p.bg} />
                      </View>
                      <Badge label={p.label} fg={p.fg} bg={p.bg} />
                    </Row>
                  );
                })}
              </View>
            )}

            <SectionHeader title="My Courses" />
            {d.courses.length === 0 ? (
              <Empty title="No courses yet" message="Courses you are enrolled in will appear here." icon={<BookOpen color={colors.mutedLight} size={28} />} />
            ) : (
              <View className="gap-3">
                {d.courses.map((c) => {
                  const tone = toneOf(c.color);
                  return (
                    <Row key={c.id} onPress={() => router.push(`/student/courses/${c.id}`)} accessibilityLabel={`${c.title}, ${c.progress}% complete`}>
                      <IconTile bg={tone.bg}>
                        <CourseIcon icon={c.icon} color={tone.fg} />
                      </IconTile>
                      <View className="flex-1 gap-1.5">
                        <View className="flex-row justify-between gap-2">
                          <Heading className="flex-1 text-[14px]">{c.title}</Heading>
                          <Body className="font-semibold" >{`${c.progress}%`}</Body>
                        </View>
                        <ProgressBar value={c.progress} color={tone.fg} track={tone.bg} />
                        <Muted>{`${c.completedLessons}/${c.totalLessons} lessons${c.teacherName ? ` · ${c.teacherName}` : ""}`}</Muted>
                      </View>
                    </Row>
                  );
                })}
              </View>
            )}
          </>
        )}
      </QueryView>
    </Screen>
  );
}
