import type { Metadata } from "next";
import { GoalForm } from "@/components/goals/goal-form";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { requireRole } from "@/lib/auth";
import { shiftDateKey, todayKey } from "@/lib/dates";

export const metadata: Metadata = { title: "New Goal" };

export default async function NewGoal() {
  const user = await requireRole("student");
  return (
    <>
      <PageHeader title="New Goal" subtitle="What do you want to achieve?" backHref="/student/planner/goals" />
      <Card className="max-w-2xl p-5 sm:p-6">
        <GoalForm defaults={{ title: "", unit: "%", targetValue: 100, currentValue: 0, targetDate: shiftDateKey(todayKey(user.timeZone), 14) }} />
      </Card>
    </>
  );
}
