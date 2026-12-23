"use client";

import { useActionState, useState } from "react";
import { saveLesson } from "@/lib/actions/content";
import { ButtonLink } from "@/components/ui/button";
import { FileUpload } from "@/components/ui/file-upload";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import { cn, isExternalUrl } from "@/lib/utils";

export interface LessonDefaults {
  id?: string;
  moduleId: string;
  title: string;
  content: string;
  videoUrl: string | null;
  duration: number;
}

export function LessonForm({
  courseId,
  modules,
  defaults,
  returnTo,
}: {
  courseId: string;
  modules: { id: string; title: string }[];
  defaults: LessonDefaults;
  returnTo: string;
}) {
  const [state, action] = useActionState(saveLesson, null);
  const stored = defaults.videoUrl && !isExternalUrl(defaults.videoUrl) ? defaults.videoUrl : null;
  const [mode, setMode] = useState<"upload" | "link">(defaults.videoUrl && !stored ? "link" : "upload");
  const errors = state?.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-5">
      {defaults.id ? <input type="hidden" name="id" value={defaults.id} /> : null}
      <input type="hidden" name="courseId" value={courseId} />
      <input type="hidden" name="returnTo" value={returnTo} />
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Lesson title" htmlFor="title" errors={errors.title} className="sm:col-span-2">
          <Input id="title" name="title" required maxLength={160} defaultValue={defaults.title} />
        </Field>
        <Field label="Duration (minutes)" htmlFor="duration" errors={errors.duration}>
          <Input id="duration" name="duration" type="number" min={0} max={1440} required defaultValue={defaults.duration} />
        </Field>
      </div>
      <Field label="Module" htmlFor="moduleId" errors={errors.moduleId}>
        <Select id="moduleId" name="moduleId" defaultValue={defaults.moduleId} required>
          {modules.map((m, i) => (
            <option key={m.id} value={m.id}>
              Module {i + 1}: {m.title}
            </option>
          ))}
        </Select>
      </Field>
      <div>
        <p className="mb-1.5 text-sm font-medium text-ink">Video</p>
        <div className="mb-3 inline-flex rounded-xl border border-line bg-background p-1 text-[13px] font-semibold">
          {(["upload", "link"] as const).map((m) => (
            <button key={m} type="button" onClick={() => setMode(m)} className={cn("rounded-lg px-3.5 py-1.5", mode === m ? "bg-card text-primary shadow-card" : "text-muted")}>
              {m === "upload" ? "Upload video" : "YouTube / Vimeo / URL"}
            </button>
          ))}
        </div>
        {mode === "upload" ? (
          <FileUpload
            name="videoRef"
            bucket="course-files"
            folder={`${courseId}/videos`}
            accept="video/*"
            maxBytes={50 * 1024 * 1024}
            defaultValue={stored}
            label="Upload a lesson video"
            hint="MP4 or WebM, up to 50 MB"
          />
        ) : (
          <Field htmlFor="videoUrl" errors={errors.videoUrl}>
            <Input id="videoUrl" name="videoUrl" type="url" placeholder="https://www.youtube.com/watch?v=…" defaultValue={stored ? "" : defaults.videoUrl ?? ""} />
          </Field>
        )}
      </div>
      <Field label="Lesson content" htmlFor="content" hint="Plain text — blank lines start a new paragraph." errors={errors.content}>
        <Textarea id="content" name="content" rows={10} maxLength={50000} defaultValue={defaults.content} />
      </Field>
      <div className="flex flex-wrap gap-3">
        <SubmitButton pendingLabel="Saving…">{defaults.id ? "Save lesson" : "Create lesson"}</SubmitButton>
        <ButtonLink href={returnTo} variant="outline">
          Cancel
        </ButtonLink>
      </div>
    </form>
  );
}
