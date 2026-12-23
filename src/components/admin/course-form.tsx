"use client";

import { useActionState, useState } from "react";
import { saveCourse } from "@/lib/actions/courses";
import { CourseIcon, courseIconKeys } from "@/components/icons";
import { ButtonLink } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import type { CourseColor, CourseStatus } from "@/lib/types";
import { cn, toneClasses } from "@/lib/utils";

export interface CourseDefaults {
  id?: string;
  title: string;
  code: string;
  description: string;
  color: CourseColor;
  icon: string;
  status: CourseStatus;
}

export function CourseForm({ defaults, teachers, cancelHref }: { defaults: CourseDefaults; teachers?: { id: string; full_name: string }[]; cancelHref: string }) {
  const [state, action] = useActionState(saveCourse, null);
  const [color, setColor] = useState<CourseColor>(defaults.color);
  const [icon, setIcon] = useState(defaults.icon);
  const errors = state?.fieldErrors ?? {};
  const tone = toneClasses[color];
  return (
    <form action={action} className="space-y-5">
      {defaults.id ? <input type="hidden" name="id" value={defaults.id} /> : null}
      <input type="hidden" name="color" value={color} />
      <input type="hidden" name="icon" value={icon} />
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-[1fr_160px]">
        <Field label="Course title" htmlFor="title" errors={errors.title}>
          <Input id="title" name="title" required minLength={2} maxLength={160} defaultValue={defaults.title} placeholder="e.g. Data Structures" />
        </Field>
        <Field label="Code" htmlFor="code" errors={errors.code}>
          <Input id="code" name="code" required maxLength={12} defaultValue={defaults.code} placeholder="DS" className="uppercase" />
        </Field>
      </div>
      <Field label="Description" htmlFor="description" errors={errors.description}>
        <Textarea id="description" name="description" rows={4} maxLength={5000} defaultValue={defaults.description} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <p className="mb-1.5 text-sm font-medium text-ink">Colour</p>
          <div className="flex gap-2">
            {(Object.keys(toneClasses) as CourseColor[]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                aria-label={c}
                aria-pressed={color === c}
                className={cn("h-9 w-9 rounded-full ring-offset-2 transition", color === c && "ring-2 ring-ink/30")}
                style={{ background: toneClasses[c].solid }}
              />
            ))}
          </div>
        </div>
        <Field label="Status" htmlFor="status" errors={errors.status}>
          <Select id="status" name="status" defaultValue={defaults.status}>
            <option value="active">Active (visible to students)</option>
            <option value="draft">Draft (staff only)</option>
            <option value="archived">Archived</option>
          </Select>
        </Field>
      </div>
      <div>
        <p className="mb-1.5 text-sm font-medium text-ink">Icon</p>
        <div className="flex flex-wrap gap-2">
          {courseIconKeys.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setIcon(key)}
              aria-label={key}
              aria-pressed={icon === key}
              className={cn(
                "flex h-11 w-11 items-center justify-center rounded-xl border transition [&_svg]:h-5 [&_svg]:w-5",
                icon === key ? cn(tone.bg, tone.text, "border-transparent") : "border-line text-muted hover:text-ink",
              )}
            >
              <CourseIcon icon={key} />
            </button>
          ))}
        </div>
      </div>
      {teachers?.length ? (
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink">Assign teachers</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {teachers.map((t) => (
              <label key={t.id} className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-line px-3 py-2.5 text-sm hover:bg-primary-50/60 has-[:checked]:border-primary has-[:checked]:bg-primary-50">
                <input type="checkbox" name="teacherIds" value={t.id} className="h-4 w-4 accent-[#6C5CE7]" />
                <span className="truncate text-ink">{t.full_name}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      <div className="flex flex-wrap gap-3">
        <SubmitButton pendingLabel="Saving…">{defaults.id ? "Save course" : "Create course"}</SubmitButton>
        <ButtonLink href={cancelHref} variant="outline">
          Cancel
        </ButtonLink>
      </div>
    </form>
  );
}
