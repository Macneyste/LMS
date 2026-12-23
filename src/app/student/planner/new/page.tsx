import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { PlanForm } from "@/components/planner/plan-form";
import { Card } from "@/components/ui/card";
import { requireRole } from "@/lib/auth";
import { getStudentCourses } from "@/lib/data/student";
import { formatInZone, isValidDateKey, todayKey } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "New Study Plan" };

export default async function NewPlan({ searchParams }: { searchParams: Promise<{ date?: string; course?: string }> }) {
  const user = await requireRole("student");
  const { date, course } = await searchParams;
  const supabase = await createClient();
  const courses = (await getStudentCourses(supabase, user.id)).filter((c) => c.enrollmentStatus === "active");
  const hour = Math.min(22, Number(formatInZone(new Date(), "H", user.timeZone)) + 1);
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    <>
      <PageHeader title="New Study Plan" subtitle="Schedule a focused study session" backHref="/student/planner" />
      <Card className="max-w-2xl p-5 sm:p-6">
        <PlanForm
          courses={courses.map((c) => ({ id: c.id, title: c.title }))}
          defaults={{
            title: "",
            courseId: courses.some((c) => c.id === course) ? course! : "",
            notes: "",
            date: isValidDateKey(date) ? date : todayKey(user.timeZone),
            startTime: `${pad(hour)}:00`,
            endTime: `${pad(hour + 1)}:00`,
          }}
        />
      </Card>
    </>
  );
}
