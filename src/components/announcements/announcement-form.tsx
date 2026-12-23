"use client";

import { useActionState, useEffect, useRef } from "react";
import { postAnnouncement } from "@/lib/actions/announcements";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";

export function AnnouncementForm({ courses, allowPlatform }: { courses: { id: string; title: string }[]; allowPlatform: boolean }) {
  const [state, action] = useActionState(postAnnouncement, null);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) form.current?.reset();
  }, [state]);
  const errors = state?.fieldErrors ?? {};
  return (
    <form ref={form} action={action} className="space-y-4">
      <FormMessage state={state} />
      <Field label="Audience" htmlFor="ann-course" errors={errors.courseId}>
        <Select id="ann-course" name="courseId" defaultValue={allowPlatform ? "" : courses[0]?.id}>
          {allowPlatform ? <option value="">Everyone (platform-wide)</option> : null}
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Title" htmlFor="ann-title" errors={errors.title}>
        <Input id="ann-title" name="title" required minLength={2} maxLength={160} placeholder="e.g. Quiz moved to Friday" />
      </Field>
      <Field label="Message" htmlFor="ann-content" errors={errors.content}>
        <Textarea id="ann-content" name="content" required rows={5} maxLength={10000} />
      </Field>
      <SubmitButton pendingLabel="Posting…">Post announcement</SubmitButton>
    </form>
  );
}
