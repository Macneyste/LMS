"use client";

import { useActionState, useEffect } from "react";
import { saveModule } from "@/lib/actions/content";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";

export function ModuleForm({
  courseId,
  module,
  onDone,
}: {
  courseId: string;
  module?: { id: string; title: string; description: string };
  onDone?: () => void;
}) {
  const [state, action] = useActionState(saveModule, null);
  useEffect(() => {
    if (state?.ok) onDone?.();
  }, [state, onDone]);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="courseId" value={courseId} />
      {module ? <input type="hidden" name="id" value={module.id} /> : null}
      <FormMessage state={state?.ok ? null : state} />
      <Input name="title" required maxLength={160} defaultValue={module?.title} placeholder="Module title" aria-label="Module title" autoFocus />
      <Textarea name="description" rows={2} maxLength={2000} defaultValue={module?.description} placeholder="Short description (optional)" aria-label="Module description" />
      <div className="flex gap-2">
        <SubmitButton size="sm" pendingLabel="Saving…">
          {module ? "Save module" : "Add module"}
        </SubmitButton>
        {onDone ? (
          <Button type="button" size="sm" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}
