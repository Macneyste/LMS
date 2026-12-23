"use client";

import { useActionState } from "react";
import { savePlan } from "@/lib/actions/planner";
import { ButtonLink } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";

export interface PlanDefaults {
  id?: string;
  title: string;
  courseId: string;
  notes: string;
  date: string;
  startTime: string;
  endTime: string;
}

export function PlanForm({ defaults, courses }: { defaults: PlanDefaults; courses: { id: string; title: string }[] }) {
  const [state, action] = useActionState(savePlan, null);
  const errors = state?.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-5">
      {defaults.id ? <input type="hidden" name="id" value={defaults.id} /> : null}
      <FormMessage state={state} />
      <Field label="Title" htmlFor="title" errors={errors.title}>
        <Input id="title" name="title" required maxLength={160} defaultValue={defaults.title} placeholder="e.g. Revise binary trees" />
      </Field>
      <Field label="Course" htmlFor="courseId" hint="Optional — link this session to a course." errors={errors.courseId}>
        <Select id="courseId" name="courseId" defaultValue={defaults.courseId}>
          <option value="">No course</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </Select>
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Date" htmlFor="date" errors={errors.date}>
          <Input id="date" name="date" type="date" required defaultValue={defaults.date} />
        </Field>
        <Field label="Start" htmlFor="startTime" errors={errors.startTime}>
          <Input id="startTime" name="startTime" type="time" required defaultValue={defaults.startTime} />
        </Field>
        <Field label="End" htmlFor="endTime" errors={errors.endTime}>
          <Input id="endTime" name="endTime" type="time" required defaultValue={defaults.endTime} />
        </Field>
      </div>
      <Field label="Notes" htmlFor="notes" errors={errors.notes}>
        <Textarea id="notes" name="notes" rows={4} maxLength={2000} defaultValue={defaults.notes} placeholder="What will you focus on?" />
      </Field>
      <div className="flex flex-wrap gap-3">
        <SubmitButton pendingLabel="Saving…">{defaults.id ? "Save changes" : "Add to planner"}</SubmitButton>
        <ButtonLink href={`/student/planner?date=${defaults.date}`} variant="outline">
          Cancel
        </ButtonLink>
      </div>
    </form>
  );
}
