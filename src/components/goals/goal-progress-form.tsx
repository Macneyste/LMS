"use client";

import { useActionState, useState } from "react";
import { updateGoalProgress } from "@/lib/actions/planner";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";

export function GoalProgressForm({ id, current, target, unit }: { id: string; current: number; target: number; unit: string }) {
  const [state, action] = useActionState(updateGoalProgress, null);
  const [value, setValue] = useState(current);
  const step = target <= 20 ? 1 : target <= 200 ? 5 : Math.round(target / 20);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={id} />
      <FormMessage state={state} />
      <div className="flex items-center gap-3">
        <input
          type="range"
          min={0}
          max={target}
          step={step}
          value={value}
          onChange={(event) => setValue(Number(event.target.value))}
          aria-label="Progress"
          className="flex-1 accent-[#6C5CE7]"
        />
        <div className="flex w-36 items-center gap-2">
          <Input
            name="currentValue"
            type="number"
            min={0}
            max={target}
            step="any"
            value={value}
            onChange={(event) => setValue(Number(event.target.value))}
            aria-label="Current value"
          />
          <span className="text-sm text-muted">{unit}</span>
        </div>
      </div>
      <SubmitButton pendingLabel="Updating…">Update progress</SubmitButton>
    </form>
  );
}
