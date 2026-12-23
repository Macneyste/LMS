import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { PlanForm } from "@/components/planner/plan-form";
import { Card } from "@/components/ui/card";
import { requireRole } from "@/lib/auth";
import { getStudentCourses } from "@/lib/data/student";
import { dateKey, formatInZone } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import type { StudyPlan } from "@/lib/types";

export const metadata: Metadata = { title: "Edit Study Plan" };

export default async function EditPlan({ params }: { params: Promise<{ planId: string }> }) {
  const user = await requireRole("student");
  const { planId } = await params;
  const supabase = await createClient();
  const [{ data }, courses] = await Promise.all([
    supabase.from("study_plans").select("*").eq("id", planId).eq("student_id", user.id).maybeSingle(),
    getStudentCourses(supabase, user.id),
  ]);
  const plan = data as StudyPlan | null;
  if (!plan) notFound();
  const tz = user.timeZone;
  return (
    <>
      <PageHeader title="Edit Study Plan" backHref={`/student/planner?date=${dateKey(plan.start_time, tz)}`} />
      <Card className="max-w-2xl p-5 sm:p-6">
        <PlanForm
          courses={courses.filter((c) => c.enrollmentStatus === "active" || c.id === plan.course_id).map((c) => ({ id: c.id, title: c.title }))}
          defaults={{
            id: plan.id,
            title: plan.title,
            courseId: plan.course_id ?? "",
            notes: plan.notes,
            date: dateKey(plan.start_time, tz),
            startTime: formatInZone(plan.start_time, "HH:mm", tz),
            endTime: formatInZone(plan.end_time, "HH:mm", tz),
          }}
        />
      </Card>
    </>
  );
}
