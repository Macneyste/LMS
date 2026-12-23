"use client";

import { useActionState, useState } from "react";
import { saveSubmission } from "@/lib/actions/submissions";
import { FileUpload } from "@/components/ui/file-upload";
import { Field, Textarea } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";

export function SubmissionForm({
  assignmentId,
  studentId,
  defaults,
}: {
  assignmentId: string;
  studentId: string;
  defaults: { text: string; fileRef: string | null; progress: number };
}) {
  const [state, action] = useActionState(saveSubmission, null);
  const [progress, setProgress] = useState(defaults.progress);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="assignmentId" value={assignmentId} />
      <FormMessage state={state} />
      <Field label="Your answer" htmlFor="submissionText" errors={state?.fieldErrors?.submissionText}>
        <Textarea
          id="submissionText"
          name="submissionText"
          defaultValue={defaults.text}
          rows={6}
          placeholder="Write your answer, notes or a link to your work…"
        />
      </Field>
      <Field label="Attachment">
        <FileUpload
          name="fileRef"
          bucket="submissions"
          folder={`${assignmentId}/${studentId}`}
          defaultValue={defaults.fileRef}
          label="Upload your work"
        />
      </Field>
      <Field label={`Progress — ${progress}%`} htmlFor="progress" hint="Track how far along you are; it updates your dashboard.">
        <input
          id="progress"
          name="progress"
          type="range"
          min={0}
          max={100}
          step={5}
          value={progress}
          onChange={(event) => setProgress(Number(event.target.value))}
          className="w-full accent-[#6C5CE7]"
        />
      </Field>
      <div className="flex flex-wrap gap-3">
        <SubmitButton name="intent" value="submit" pendingLabel="Submitting…">
          Submit assignment
        </SubmitButton>
        <SubmitButton name="intent" value="draft" variant="outline" pendingLabel="Saving…">
          Save draft
        </SubmitButton>
      </div>
    </form>
  );
}
