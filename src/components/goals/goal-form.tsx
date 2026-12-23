"use client";

import { useActionState } from "react";
import { saveGoal } from "@/lib/actions/planner";
import { ButtonLink } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";

export interface GoalDefaults {
  id?: string;
  title: string;
  unit: string;
  targetValue: number;
  currentValue: number;
  targetDate: string;
}

export function GoalForm({ defaults }: { defaults: GoalDefaults }) {
  const [state, action] = useActionState(saveGoal, null);
  const errors = state?.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-5">
      {defaults.id ? <input type="hidden" name="id" value={defaults.id} /> : null}
      <FormMessage state={state} />
      <Field label="Goal" htmlFor="title" errors={errors.title}>
        <Input id="title" name="title" required maxLength={160} defaultValue={defaults.title} placeholder="e.g. Complete Data Structures" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Target" htmlFor="targetValue" errors={errors.targetValue}>
          <Input id="targetValue" name="targetValue" type="number" min={0.01} step="any" required defaultValue={defaults.targetValue} />
        </Field>
        <Field label="Current progress" htmlFor="currentValue" errors={errors.currentValue}>
          <Input id="currentValue" name="currentValue" type="number" min={0} step="any" defaultValue={defaults.currentValue} />
        </Field>
        <Field label="Unit" htmlFor="unit" hint="%, lessons, hours…" errors={errors.unit}>
          <Input id="unit" name="unit" maxLength={24} defaultValue={defaults.unit} />
        </Field>
      </div>
      <Field label="Target date" htmlFor="targetDate" errors={errors.targetDate}>
        <Input id="targetDate" name="targetDate" type="date" required defaultValue={defaults.targetDate} className="sm:max-w-xs" />
      </Field>
      <div className="flex flex-wrap gap-3">
        <SubmitButton pendingLabel="Saving…">{defaults.id ? "Save changes" : "Create goal"}</SubmitButton>
        <ButtonLink href={defaults.id ? `/student/planner/goals/${defaults.id}` : "/student/planner/goals"} variant="outline">
          Cancel
        </ButtonLink>
      </div>
    </form>
  );
}
