"use client";

import { useActionState, useState, useTransition } from "react";
import { Undo2 } from "lucide-react";
import { gradeSubmission, returnSubmission } from "@/lib/actions/assignments";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionState } from "@/lib/types";

export function GradeForm({
  submissionId,
  totalMarks,
  defaults,
}: {
  submissionId: string;
  totalMarks: number;
  defaults: { marks: number | null; feedback: string };
}) {
  const [state, action] = useActionState(gradeSubmission, null);
  const [returned, setReturned] = useState<ActionState | null>(null);
  const [pending, start] = useTransition();
  const [marks, setMarks] = useState<string>(defaults.marks == null ? "" : String(defaults.marks));
  const pct = marks === "" ? null : Math.round((Number(marks) / totalMarks) * 100);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="submissionId" value={submissionId} />
      <FormMessage state={returned ?? state} />
      <Field label={`Marks (out of ${totalMarks})`} htmlFor="marks" errors={state?.fieldErrors?.marks}>
        <div className="flex items-center gap-3">
          <Input id="marks" name="marks" type="number" min={0} max={totalMarks} step="0.5" required value={marks} onChange={(e) => setMarks(e.target.value)} className="max-w-[140px]" />
          {pct != null && !Number.isNaN(pct) ? <span className="text-sm font-semibold text-primary">{pct}%</span> : null}
        </div>
      </Field>
      <Field label="Feedback" htmlFor="feedback" errors={state?.fieldErrors?.feedback}>
        <Textarea id="feedback" name="feedback" rows={5} maxLength={10000} defaultValue={defaults.feedback} placeholder="What went well, and what to improve…" />
      </Field>
      <div className="flex flex-wrap gap-2">
        <SubmitButton pendingLabel="Saving…">{defaults.marks == null ? "Save grade" : "Update grade"}</SubmitButton>
        <Button
          type="button"
          variant="ghost"
          disabled={pending}
          onClick={() => {
            if (confirm("Return this submission to the student for revision? Any grade will be removed.")) start(async () => setReturned(await returnSubmission(submissionId)));
          }}
        >
          <Undo2 className="h-4 w-4" /> Return for revision
        </Button>
      </div>
    </form>
  );
}
