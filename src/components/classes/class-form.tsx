"use client";

import { useActionState, useState } from "react";
import { saveClass } from "@/lib/actions/classes";
import { ButtonLink } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";

export interface ClassDefaults {
  id?: string;
  courseId: string;
  teacherId: string;
  title: string;
  description: string;
  date: string;
  startTime: string;
  endTime: string;
  meetingUrl: string;
}

export function ClassForm({
  courses,
  teachersByCourse,
  defaults,
  cancelHref,
}: {
  courses: { id: string; title: string }[];
  /** Admins pick the teacher; omit for teachers (they teach the class themselves). */
  teachersByCourse?: Record<string, { id: string; full_name: string }[]>;
  defaults: ClassDefaults;
  cancelHref: string;
}) {
  const [state, action] = useActionState(saveClass, null);
  const [courseId, setCourseId] = useState(defaults.courseId || courses[0]?.id || "");
  const errors = state?.fieldErrors ?? {};
  const teachers = teachersByCourse?.[courseId] ?? [];
  return (
    <form action={action} className="space-y-5">
      {defaults.id ? <input type="hidden" name="id" value={defaults.id} /> : null}
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Course" htmlFor="courseId" errors={errors.courseId}>
          <Select id="courseId" name="courseId" value={courseId} onChange={(e) => setCourseId(e.target.value)} required>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </Select>
        </Field>
        {teachersByCourse ? (
          <Field label="Teacher" htmlFor="teacherId" errors={errors.teacherId}>
            <Select id="teacherId" name="teacherId" key={courseId} defaultValue={teachers.some((t) => t.id === defaults.teacherId) ? defaults.teacherId : teachers[0]?.id ?? ""}>
              {teachers.length ? null : <option value="">No teacher assigned</option>}
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.full_name}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
      </div>
      <Field label="Class title" htmlFor="title" errors={errors.title}>
        <Input id="title" name="title" required minLength={2} maxLength={160} defaultValue={defaults.title} placeholder="e.g. Binary Search Trees" />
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
      <Field label="Meeting link" htmlFor="meetingUrl" hint="Optional — a Jitsi link is created automatically when you start the class." errors={errors.meetingUrl}>
        <Input id="meetingUrl" name="meetingUrl" type="url" defaultValue={defaults.meetingUrl} placeholder="https://" />
      </Field>
      <Field label="Description" htmlFor="description" errors={errors.description}>
        <Textarea id="description" name="description" rows={4} maxLength={4000} defaultValue={defaults.description} placeholder="What will this class cover?" />
      </Field>
      <div className="flex flex-wrap gap-3">
        <SubmitButton pendingLabel="Saving…">{defaults.id ? "Save changes" : "Schedule class"}</SubmitButton>
        <ButtonLink href={cancelHref} variant="outline">
          Cancel
        </ButtonLink>
      </div>
    </form>
  );
}
