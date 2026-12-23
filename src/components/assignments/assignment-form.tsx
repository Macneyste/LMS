"use client";

import { useActionState, useState } from "react";
import { saveAssignment } from "@/lib/actions/assignments";
import { ButtonLink } from "@/components/ui/button";
import { FileUpload } from "@/components/ui/file-upload";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import type { Priority } from "@/lib/types";
import { isExternalUrl } from "@/lib/utils";

export interface AssignmentDefaults {
  id?: string;
  courseId: string;
  title: string;
  description: string;
  dueDate: string;
  dueTime: string;
  priority: Priority;
  totalMarks: number;
  attachment: string | null;
}

export function AssignmentForm({ courses, defaults, cancelHref }: { courses: { id: string; title: string }[]; defaults: AssignmentDefaults; cancelHref: string }) {
  const [state, action] = useActionState(saveAssignment, null);
  const [courseId, setCourseId] = useState(defaults.courseId);
  const errors = state?.fieldErrors ?? {};
  const external = defaults.attachment && isExternalUrl(defaults.attachment) ? defaults.attachment : "";
  return (
    <form action={action} className="space-y-5">
      {defaults.id ? <input type="hidden" name="id" value={defaults.id} /> : null}
      <FormMessage state={state} />
      <Field label="Course" htmlFor="courseId" errors={errors.courseId}>
        <Select id="courseId" name="courseId" value={courseId} onChange={(e) => setCourseId(e.target.value)} disabled={Boolean(defaults.id)}>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </Select>
        {defaults.id ? <input type="hidden" name="courseId" value={courseId} /> : null}
      </Field>
      <Field label="Title" htmlFor="title" errors={errors.title}>
        <Input id="title" name="title" required minLength={2} maxLength={160} defaultValue={defaults.title} placeholder="e.g. DSA Module 3 Assignment" />
      </Field>
      <Field label="Instructions" htmlFor="description" errors={errors.description}>
        <Textarea id="description" name="description" rows={6} maxLength={10000} defaultValue={defaults.description} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-4">
        <Field label="Due date" htmlFor="dueDate" errors={errors.dueDate}>
          <Input id="dueDate" name="dueDate" type="date" required defaultValue={defaults.dueDate} />
        </Field>
        <Field label="Due time" htmlFor="dueTime" errors={errors.dueTime}>
          <Input id="dueTime" name="dueTime" type="time" required defaultValue={defaults.dueTime} />
        </Field>
        <Field label="Priority" htmlFor="priority" errors={errors.priority}>
          <Select id="priority" name="priority" defaultValue={defaults.priority}>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </Select>
        </Field>
        <Field label="Total marks" htmlFor="totalMarks" errors={errors.totalMarks}>
          <Input id="totalMarks" name="totalMarks" type="number" min={1} max={1000} step="0.5" required defaultValue={defaults.totalMarks} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Attachment" hint="Optional brief, template or dataset.">
          <FileUpload
            key={courseId}
            name="attachmentRef"
            bucket="course-files"
            folder={`${courseId}/assignments`}
            defaultValue={defaults.attachment && !external ? defaults.attachment : null}
            label="Upload a file"
          />
        </Field>
        <Field label="…or a link" htmlFor="attachmentUrl" errors={errors.attachmentUrl}>
          <Input id="attachmentUrl" name="attachmentUrl" type="url" placeholder="https://" defaultValue={external} />
        </Field>
      </div>
      <div className="flex flex-wrap gap-3">
        <SubmitButton pendingLabel="Saving…">{defaults.id ? "Save changes" : "Create assignment"}</SubmitButton>
        <ButtonLink href={cancelHref} variant="outline">
          Cancel
        </ButtonLink>
      </div>
    </form>
  );
}
