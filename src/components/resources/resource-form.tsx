"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { saveResource } from "@/lib/actions/resources";
import { FileUpload } from "@/components/ui/file-upload";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import { cn } from "@/lib/utils";

export function ResourceForm({ courses, defaultCourseId }: { courses: { id: string; title: string }[]; defaultCourseId?: string }) {
  const [state, action] = useActionState(saveResource, null);
  const [courseId, setCourseId] = useState(defaultCourseId ?? courses[0]?.id ?? "");
  const [mode, setMode] = useState<"upload" | "link">("upload");
  const [meta, setMeta] = useState<{ size: number; type: string } | null>(null);
  const [formKey, setFormKey] = useState(0);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) {
      form.current?.reset();
      setMeta(null);
      setFormKey((k) => k + 1);
    }
  }, [state]);

  if (!courses.length) return <p className="text-sm text-muted">You need an assigned course before adding resources.</p>;
  const errors = state?.fieldErrors ?? {};

  return (
    <form ref={form} action={action} className="space-y-4">
      <FormMessage state={state} />
      <Field label="Course" htmlFor="res-course" errors={errors.courseId}>
        <Select id="res-course" name="courseId" value={courseId} onChange={(e) => setCourseId(e.target.value)}>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Title" htmlFor="res-title" errors={errors.title}>
        <Input id="res-title" name="title" required maxLength={160} placeholder="e.g. Week 4 lecture slides" />
      </Field>
      <Field label="Description" htmlFor="res-desc" errors={errors.description}>
        <Textarea id="res-desc" name="description" rows={2} maxLength={2000} />
      </Field>
      <div className="inline-flex rounded-xl border border-line bg-background p-1 text-[13px] font-semibold">
        {(["upload", "link"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={cn("rounded-lg px-3.5 py-1.5", mode === m ? "bg-card text-primary shadow-card" : "text-muted")}
          >
            {m === "upload" ? "Upload file" : "External link"}
          </button>
        ))}
      </div>
      {mode === "upload" ? (
        <Field errors={errors.fileRef}>
          <FileUpload
            key={`${courseId}-${formKey}`}
            name="fileRef"
            bucket="course-files"
            folder={`${courseId}/resources`}
            label="Choose a file"
            hint="PDF, slides, documents, images or video — up to 50 MB"
            onUploaded={(info) => setMeta({ size: info.size, type: info.type })}
          />
          <input type="hidden" name="fileSize" value={meta?.size ?? ""} />
          <input type="hidden" name="fileType" value={meta?.type ?? ""} />
        </Field>
      ) : (
        <Field label="URL" htmlFor="res-url" errors={errors.url}>
          <Input id="res-url" name="url" type="url" placeholder="https://" />
        </Field>
      )}
      <SubmitButton pendingLabel="Saving…">Add resource</SubmitButton>
    </form>
  );
}
