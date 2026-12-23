import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarPlus } from "lucide-react";
import { Fab } from "@/components/layout/fab";
import { PageHeader } from "@/components/layout/page-header";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TabLinks } from "@/components/ui/tabs";
import { requireRole } from "@/lib/auth";
import { classState, getClassesForTab, type ClassTab } from "@/lib/data/classes";
import { getClassById, getTeachersByCourse, resolveFileUrl } from "@/lib/data/common";
import { getManagedCourses } from "@/lib/data/staff";
import { dateKey, formatInZone, isValidDateKey, todayKey } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { ClassDetails } from "./class-details";
import { ClassForm } from "./class-form";
import { ClassList } from "./class-list";
import { ClassManagePanel } from "./class-manage-panel";

type StaffRole = "teacher" | "admin";

const tabs: { value: ClassTab; label: string }[] = [
  { value: "upcoming", label: "Upcoming" },
  { value: "active", label: "Live" },
  { value: "past", label: "Past" },
  { value: "recorded", label: "Recorded" },
];

export async function StaffClassesPage({ role, tab: rawTab, course }: { role: StaffRole; tab?: string; course?: string }) {
  const user = await requireRole(role);
  const tab = (tabs.find((t) => t.value === rawTab)?.value ?? "upcoming") as ClassTab;
  const supabase = await createClient();
  const courses = await getManagedCourses(supabase, role === "teacher" ? { teacherId: user.id } : {});
  const selected = courses.some((c) => c.id === course) ? course : undefined;
  const items = await getClassesForTab(supabase, tab, { courseIds: selected ? [selected] : courses.map((c) => c.id), limit: 80 });
  const base = `/${role}/live-classes`;
  const q = (extra: Record<string, string | undefined>) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries({ tab, course: selected, ...extra })) if (v) params.set(k, v);
    return `${base}?${params}`;
  };
  return (
    <>
      <PageHeader
        title="Live Classes"
        subtitle={role === "teacher" ? "Schedule, run and record your classes" : "All live classes across the institution"}
        backHref={`/${role}/dashboard`}
        action={
          <ButtonLink href={`${base}/new${selected ? `?course=${selected}` : ""}`} size="sm">
            <CalendarPlus className="h-4 w-4" /> Schedule class
          </ButtonLink>
        }
      />
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <TabLinks full className="lg:inline-flex lg:w-auto" tabs={tabs.map((t) => ({ label: t.label, href: q({ tab: t.value }), active: t.value === tab }))} />
        <div className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1">
          {[{ id: undefined, code: "All" }, ...courses.map((c) => ({ id: c.id, code: c.code }))].map((c) => (
            <Link
              key={c.id ?? "all"}
              href={q({ course: c.id ?? "" })}
              scroll={false}
              className={cn(
                "shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold",
                selected === c.id ? "bg-primary text-white" : "border border-line bg-card text-ink-soft hover:border-primary/40",
              )}
            >
              {c.code}
            </Link>
          ))}
        </div>
      </div>
      <ClassList
        items={items}
        timeZone={user.timeZone}
        hrefFor={(item) => `${base}/${item.id}`}
        emptyTitle={tab === "active" ? "No classes are live right now" : tab === "recorded" ? "No recordings yet" : tab === "past" ? "No past classes" : "No upcoming classes"}
        showRecording={tab === "recorded"}
      />
      <Fab href={`${base}/new`} label="Schedule class" />
    </>
  );
}

export async function ClassEditorPage({ role, classId, date, course }: { role: StaffRole; classId?: string; date?: string; course?: string }) {
  const user = await requireRole(role);
  const supabase = await createClient();
  const tz = user.timeZone;
  const courses = await getManagedCourses(supabase, role === "teacher" ? { teacherId: user.id } : {});
  const base = `/${role}/live-classes`;
  const existing = classId ? await getClassById(supabase, classId) : null;
  if (classId && (!existing || !courses.some((c) => c.id === existing.course_id))) notFound();
  if (!courses.length) {
    return (
      <>
        <PageHeader title="Schedule Class" backHref={base} />
        <Card className="p-6 text-sm text-muted">You need an assigned course before you can schedule classes.</Card>
      </>
    );
  }
  const teachersByCourse =
    role === "admin"
      ? Object.fromEntries([...(await getTeachersByCourse(supabase, courses.map((c) => c.id))).entries()].map(([k, v]) => [k, v.map((t) => ({ id: t.id, full_name: t.full_name }))]))
      : undefined;
  const hour = Math.min(22, Number(formatInZone(new Date(), "H", tz)) + 1);
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    <>
      <PageHeader title={existing ? "Edit Class" : "Schedule Class"} backHref={existing ? `${base}/${existing.id}` : base} />
      <Card className="max-w-3xl p-5 sm:p-6">
        <ClassForm
          courses={courses.map((c) => ({ id: c.id, title: c.title }))}
          teachersByCourse={teachersByCourse}
          cancelHref={existing ? `${base}/${existing.id}` : base}
          defaults={
            existing
              ? {
                  id: existing.id,
                  courseId: existing.course_id,
                  teacherId: existing.teacher_id ?? "",
                  title: existing.title,
                  description: existing.description,
                  date: dateKey(existing.start_time, tz),
                  startTime: formatInZone(existing.start_time, "HH:mm", tz),
                  endTime: formatInZone(existing.end_time, "HH:mm", tz),
                  meetingUrl: existing.meeting_url ?? "",
                }
              : {
                  courseId: courses.some((c) => c.id === course) ? course! : courses[0].id,
                  teacherId: "",
                  title: "",
                  description: "",
                  date: isValidDateKey(date) ? date : todayKey(tz),
                  startTime: `${pad(hour)}:00`,
                  endTime: `${pad(hour + 1)}:00`,
                  meetingUrl: "",
                }
          }
        />
      </Card>
    </>
  );
}

export async function StaffClassDetailPage({ role, classId }: { role: StaffRole; classId: string }) {
  const user = await requireRole(role);
  if (!/^[0-9a-f-]{36}$/i.test(classId)) notFound();
  const supabase = await createClient();
  const item = await getClassById(supabase, classId);
  if (!item) notFound();
  const { data: canManage } = await supabase.rpc("can_manage_course", { p_course: item.course_id });
  if (!canManage) notFound();
  const recordingSrc = await resolveFileUrl(supabase, item.recording_url);
  const { count: marked } = await supabase.from("attendance").select("id", { count: "exact", head: true }).eq("class_id", item.id);
  const base = `/${role}/live-classes`;
  return (
    <>
      <PageHeader title={item.title} subtitle={item.course?.title} backHref={base} />
      <ClassDetails
        item={item}
        timeZone={user.timeZone}
        recordingSrc={recordingSrc}
        actions={<span className="text-xs text-muted">{marked ?? 0} attendance records</span>}
        aside={
          <ClassManagePanel
            id={item.id}
            courseId={item.course_id}
            state={classState(item)}
            status={item.status}
            recordingUrl={item.recording_url}
            editHref={`${base}/${item.id}/edit`}
            attendanceHref={`/${role}/attendance/${item.id}`}
          />
        }
      />
    </>
  );
}
