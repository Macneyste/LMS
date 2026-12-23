"use client";

import { useActionState, useState, useTransition } from "react";
import { enrollStudent, deleteEnrollment, setEnrollmentStatus } from "@/lib/actions/enrollments";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionState, EnrollmentStatus } from "@/lib/types";

export function EnrollPanel({
  studentId,
  enrollments,
  courses,
}: {
  studentId: string;
  enrollments: { id: string; status: EnrollmentStatus; course: { id: string; title: string; code: string } }[];
  courses: { id: string; title: string }[];
}) {
  const [state, action] = useActionState(enrollStudent, null);
  const [result, setResult] = useState<ActionState | null>(null);
  const [pending, start] = useTransition();
  const enrolled = new Set(enrollments.filter((e) => e.status !== "dropped").map((e) => e.course.id));
  const available = courses.filter((c) => !enrolled.has(c.id));
  return (
    <Card className="p-5">
      <p className="mb-3 text-sm font-semibold text-ink">Enrollments</p>
      <FormMessage state={result ?? state} className="mb-3" />
      <ul className="mb-4 space-y-2">
        {enrollments.map((e) => (
          <li key={e.id} className="flex items-center gap-2 rounded-xl border border-line/70 px-3 py-2">
            <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink">{e.course.title}</span>
            <Badge tone={e.status === "active" ? "green" : e.status === "completed" ? "blue" : "gray"}>{e.status}</Badge>
            <Select
              aria-label={`Change status for ${e.course.title}`}
              value=""
              disabled={pending}
              onChange={(ev) => {
                const v = ev.target.value;
                if (v === "delete") {
                  if (confirm("Remove this enrollment and the student's progress records for it?")) start(async () => setResult(await deleteEnrollment(e.id)));
                } else if (v) start(async () => setResult(await setEnrollmentStatus(e.id, v as EnrollmentStatus)));
              }}
              className="h-8 w-[92px] px-2 text-xs"
            >
              <option value="">Change</option>
              {e.status !== "active" ? <option value="active">Active</option> : null}
              {e.status !== "completed" ? <option value="completed">Completed</option> : null}
              {e.status !== "dropped" ? <option value="dropped">Drop</option> : null}
              <option value="delete">Remove</option>
            </Select>
          </li>
        ))}
        {enrollments.length === 0 ? <li className="text-sm text-muted">Not enrolled in any course.</li> : null}
      </ul>
      {available.length ? (
        <form action={action} className="flex gap-2">
          <input type="hidden" name="studentId" value={studentId} />
          <Select name="courseIds" aria-label="Course to enroll in" className="flex-1">
            {available.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </Select>
          <SubmitButton size="sm" pendingLabel="…" className="h-11">
            Enroll
          </SubmitButton>
        </form>
      ) : null}
    </Card>
  );
}
