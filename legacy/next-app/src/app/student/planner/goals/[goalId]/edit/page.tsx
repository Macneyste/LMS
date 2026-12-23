import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GoalForm } from "@/components/goals/goal-form";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { StudyGoal } from "@/lib/types";

export const metadata: Metadata = { title: "Edit Goal" };

export default async function EditGoal({ params }: { params: Promise<{ goalId: string }> }) {
  const user = await requireRole("student");
  const { goalId } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("study_goals").select("*").eq("id", goalId).eq("student_id", user.id).maybeSingle();
  const goal = data as StudyGoal | null;
  if (!goal) notFound();
  return (
    <>
      <PageHeader title="Edit Goal" backHref={`/student/planner/goals/${goal.id}`} />
      <Card className="max-w-2xl p-5 sm:p-6">
        <GoalForm
          defaults={{
            id: goal.id,
            title: goal.title,
            unit: goal.unit,
            targetValue: Number(goal.target_value),
            currentValue: Number(goal.current_value),
            targetDate: goal.target_date,
          }}
        />
      </Card>
    </>
  );
}
