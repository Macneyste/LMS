import type { Metadata } from "next";
import { ClipboardList } from "lucide-react";
import { AssignmentCard } from "@/components/assignments/assignment-card";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { TabLinks } from "@/components/ui/tabs";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Assignment, Grade, Submission } from "@/lib/types";

export const metadata: Metadata = { title: "Assignments" };

type Row = Assignment & { course: { title: string; color: string; icon: string; status: string } | null };

export default async function StudentAssignments({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requireRole("student");
  const { tab: raw } = await searchParams;
  const tab = raw === "submitted" || raw === "graded" ? raw : "pending";
  const supabase = await createClient();

  const [{ data: enrollments }, { data: subs }, { data: grades }] = await Promise.all([
    supabase.from("enrollments").select("course_id, status").eq("student_id", user.id).neq("status", "dropped"),
    supabase.from("submissions").select("*").eq("student_id", user.id),
    supabase.from("grades").select("*").eq("student_id", user.id),
  ]);
  const courseIds = (enrollments ?? []).map((e) => e.course_id as string);
  const activeIds = new Set((enrollments ?? []).filter((e) => e.status === "active").map((e) => e.course_id as string));
  const { data: assignments } = courseIds.length
    ? await supabase
        .from("assignments")
        .select("*, course:courses(title, color, icon, status)")
        .in("course_id", courseIds)
        .order("due_date", { ascending: true })
    : { data: [] };

  const subMap = new Map(((subs ?? []) as Submission[]).map((s) => [s.assignment_id, s]));
  const gradeMap = new Map(((grades ?? []) as Grade[]).map((g) => [g.submission_id, g]));
  const rows = (assignments ?? []) as Row[];

  const pending = rows.filter((a) => activeIds.has(a.course_id) && (!subMap.get(a.id) || subMap.get(a.id)!.status === "in_progress"));
  const submitted = rows.filter((a) => subMap.get(a.id)?.status === "submitted").reverse();
  const graded = rows
    .filter((a) => subMap.get(a.id)?.status === "graded")
    .sort((a, b) => b.due_date.localeCompare(a.due_date));
  const list = tab === "submitted" ? submitted : tab === "graded" ? graded : pending;

  return (
    <>
      <PageHeader title="Assignments" subtitle="Track, submit and review your work" backHref="/student/dashboard" />
      <TabLinks
        full
        className="mb-5 md:inline-flex md:w-auto"
        tabs={[
          { label: "Pending", href: "/student/assignments", active: tab === "pending", count: pending.length },
          { label: "Submitted", href: "/student/assignments?tab=submitted", active: tab === "submitted", count: submitted.length },
          { label: "Graded", href: "/student/assignments?tab=graded", active: tab === "graded", count: graded.length },
        ]}
      />
      {list.length === 0 ? (
        <EmptyState icon={<ClipboardList />} title={tab === "pending" ? "You're all caught up!" : "Nothing here yet"} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {list.map((a) => {
            const s = subMap.get(a.id);
            const g = s ? gradeMap.get(s.id) : undefined;
            return (
              <AssignmentCard
                key={a.id}
                href={`/student/assignments/${a.id}`}
                title={a.title}
                courseTitle={a.course?.title}
                courseIcon={a.course?.icon}
                courseColor={a.course?.color}
                dueDate={a.due_date}
                priority={a.priority}
                timeZone={user.timeZone}
                status={tab}
                progress={tab === "graded" ? undefined : s?.progress_percentage ?? 0}
                grade={g ? { letter: g.grade, marks: Number(g.marks), total: Number(a.total_marks) } : null}
              />
            );
          })}
        </div>
      )}
    </>
  );
}
