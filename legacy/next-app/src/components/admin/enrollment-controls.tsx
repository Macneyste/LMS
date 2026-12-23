"use client";

import { useActionState, useTransition } from "react";
import { deleteEnrollment, enrollStudent, setEnrollmentStatus } from "@/lib/actions/enrollments";
import { Field, Select } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import type { EnrollmentStatus } from "@/lib/types";

export function EnrollForm({ students, courses }: { students: { id: string; full_name: string; email: string }[]; courses: { id: string; title: string; code: string }[] }) {
  const [state, action] = useActionState(enrollStudent, null);
  return (
    <form action={action} className="space-y-4">
      <FormMessage state={state} />
      <Field label="Student" htmlFor="en-student" errors={state?.fieldErrors?.studentId}>
        <Select id="en-student" name="studentId" required defaultValue="">
          <option value="" disabled>
            Choose a student…
          </option>
          {students.map((s) => (
            <option key={s.id} value={s.id}>
              {s.full_name} — {s.email}
            </option>
          ))}
        </Select>
      </Field>
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-ink">Courses</legend>
        <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
          {courses.map((c) => (
            <label key={c.id} className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-line px-3 py-2 text-[13px] hover:bg-primary-50/60 has-[:checked]:border-primary has-[:checked]:bg-primary-50">
              <input type="checkbox" name="courseIds" value={c.id} className="h-4 w-4 accent-[#6C5CE7]" />
              <span className="min-w-0 flex-1 truncate text-ink">{c.title}</span>
              <span className="text-xs text-muted">{c.code}</span>
            </label>
          ))}
        </div>
        {state?.fieldErrors?.courseIds ? <p className="mt-1.5 text-xs text-danger">Choose at least one course.</p> : null}
      </fieldset>
      <SubmitButton pendingLabel="Enrolling…">Enroll student</SubmitButton>
    </form>
  );
}

export function EnrollmentRowActions({ id, status }: { id: string; status: EnrollmentStatus }) {
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; message?: string }>) =>
    start(async () => {
      const r = await fn();
      if (!r.ok && r.message) alert(r.message);
    });
  return (
    <Select
      aria-label="Enrollment actions"
      value=""
      disabled={pending}
      onChange={(e) => {
        const v = e.target.value;
        if (v === "delete") {
          if (confirm("Remove this enrollment? The student's progress for this course will be hidden.")) run(() => deleteEnrollment(id));
        } else if (v) run(() => setEnrollmentStatus(id, v as EnrollmentStatus));
      }}
      className="h-8 w-[110px] px-2 text-xs"
    >
      <option value="">Actions</option>
      {status !== "active" ? <option value="active">Set active</option> : null}
      {status !== "completed" ? <option value="completed">Mark completed</option> : null}
      {status !== "dropped" ? <option value="dropped">Drop</option> : null}
      <option value="delete">Remove</option>
    </Select>
  );
}
