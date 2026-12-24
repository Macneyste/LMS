import { Text, View } from "react-native";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, CalendarCheck, CalendarDays, ClipboardCheck, FolderOpen, Settings, Users } from "lucide-react-native";
import { tones } from "@learnova/design-tokens";
import { CourseIcon } from "@/components/icons";
import { HomeActions } from "@/components/home-actions";
import { QueryView, Screen } from "@/components/screen";
import { Shortcuts } from "@/components/shortcuts";
import { Avatar, Badge, Body, Card, Empty, Heading, IconTile, Muted, ProgressBar, Row, SectionHeader, StatTile } from "@/components/ui";
import { api } from "@/lib/api";
import { dueLabel, formatShortDate, formatTime, greetingFor, priorityTone, toneOf } from "@/lib/format";
import { useMe } from "@/lib/session";

const shortcuts = [
  { href: "/teacher/courses", label: "Courses", icon: BookOpen, tone: tones.primary },
  { href: "/teacher/calendar", label: "Calendar", icon: CalendarDays, tone: tones.info },
  { href: "/teacher/resources", label: "Resources", icon: FolderOpen, tone: tones.success },
  { href: "/teacher/settings", label: "Settings", icon: Settings, tone: tones.warning },
] as const;

export default function TeacherHome() {
  const me = useMe();
  const dashboard = useQuery({ queryKey: ["dashboard", "teacher"], queryFn: api.dashboard.teacher });

  return (
    <Screen onRefresh={() => void dashboard.refetch()} refreshing={dashboard.isRefetching}>
      <View className="mb-5 mt-2 flex-row items-center justify-between">
        <View className="flex-1">
          <Muted className="text-[13px]">{`${greetingFor(me.timezone)},`}</Muted>
          <Text className="font-bold text-[22px] text-ink">{me.teacherProfile?.title ? `${me.teacherProfile.title} ${me.lastName}` : me.firstName}</Text>
        </View>
        <HomeActions segment="teacher" unreadNotifications={dashboard.data?.unreadNotifications} />
      </View>

      <QueryView query={dashboard}>
        {(d) => (
          <>
            <View className="gap-3">
              <View className="flex-row gap-3">
                <StatTile label="Courses" value={String(d.stats.courses)} hint={`${d.stats.students} students`} bg={tones.primary.bg} icon={<BookOpen color={tones.primary.fg} size={20} />} />
                <StatTile label="Classes today" value={String(d.stats.todayClasses)} hint={`${d.stats.upcomingClasses} upcoming`} bg={tones.info.bg} icon={<Users color={tones.info.fg} size={20} />} />
              </View>
              <View className="flex-row gap-3">
                <StatTile label="To grade" value={String(d.stats.pendingGrading)} hint="Submissions" bg={tones.warning.bg} icon={<ClipboardCheck color={tones.warning.fg} size={20} />} />
                <StatTile label="Attendance" value={d.stats.attendanceRate == null ? "—" : `${d.stats.attendanceRate}%`} hint="Your classes" bg={tones.success.bg} icon={<CalendarCheck color={tones.success.fg} size={20} />} />
              </View>
            </View>

            <Shortcuts items={shortcuts} />

            <SectionHeader title="Today's Classes" action="All classes" onAction={() => router.push("/teacher/classes")} />
            {d.todayClasses.length === 0 ? (
              <Empty title="No classes today" />
            ) : (
              <View className="gap-3">
                {d.todayClasses.map((c) => {
                  const tone = toneOf(c.course.color);
                  return (
                    <Row key={c.id} onPress={() => router.push(`/teacher/classes/${c.id}`)} accessibilityLabel={`${c.title}, take attendance`}>
                      <View className="h-12 w-1 rounded-full" style={{ backgroundColor: tone.fg }} />
                      <View className="flex-1">
                        <Muted>{`${formatTime(c.startTime, me.timezone)} – ${formatTime(c.endTime, me.timezone)}`}</Muted>
                        <Heading className="text-[15px]">{c.title}</Heading>
                        <Muted>{c.course.title}</Muted>
                      </View>
                      {c.status === "LIVE" ? <Badge label="Live" fg={tones.danger.fg} bg={tones.danger.bg} /> : <Badge label="Attendance" fg={tones.primary.fg} bg={tones.primary.bg} />}
                    </Row>
                  );
                })}
              </View>
            )}

            <SectionHeader title="Waiting for a grade" action="Assignments" onAction={() => router.push("/teacher/assignments")} />
            {d.toGrade.length === 0 ? (
              <Empty title="All caught up" message="New submissions will appear here." />
            ) : (
              <View className="gap-3">
                {d.toGrade.slice(0, 5).map((s) => (
                  <Row key={s.submissionId} onPress={() => router.push(`/teacher/submissions/${s.submissionId}`)} accessibilityLabel={`Grade ${s.student.fullName}, ${s.assignment.title}`}>
                    <Avatar name={s.student.fullName} url={s.student.avatarUrl} />
                    <View className="flex-1">
                      <Heading className="text-[14px]">{s.student.fullName}</Heading>
                      <Muted numberOfLines={1}>{`${s.assignment.title} · ${s.course.code}`}</Muted>
                    </View>
                    {s.isLate ? <Badge label="Late" fg={tones.danger.fg} bg={tones.danger.bg} /> : s.submittedAt ? <Muted>{formatShortDate(s.submittedAt, me.timezone)}</Muted> : null}
                  </Row>
                ))}
              </View>
            )}

            <SectionHeader title="Upcoming deadlines" />
            {d.deadlines.length === 0 ? (
              <Empty title="No upcoming deadlines" />
            ) : (
              <View className="gap-3">
                {d.deadlines.map((a) => {
                  const p = priorityTone[a.priority] ?? priorityTone.MEDIUM;
                  return (
                    <Row key={a.id} onPress={() => router.push(`/teacher/assignments/${a.id}`)} accessibilityLabel={a.title}>
                      <View className="flex-1">
                        <Heading className="text-[14px]">{a.title}</Heading>
                        <Muted>{`${a.course.code} · ${dueLabel(a.dueDate, me.timezone)} · ${a.submitted} submitted`}</Muted>
                      </View>
                      <Badge label={p.label} fg={p.fg} bg={p.bg} />
                    </Row>
                  );
                })}
              </View>
            )}

            <SectionHeader title="Course completion" />
            <Card className="gap-4">
              {d.courses.map((c) => {
                const tone = toneOf(c.color);
                return (
                  <View key={c.id} className="flex-row items-center gap-3">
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
                      <Muted>{`${c.students} students`}</Muted>
                    </View>
                  </View>
                );
              })}
            </Card>
          </>
        )}
      </QueryView>
    </Screen>
  );
}
