"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from "lucide-react";
import { deleteLesson, deleteModule, moveLesson, moveModule } from "@/lib/actions/content";
import { Button } from "@/components/ui/button";
import type { ActionState } from "@/lib/types";
import { ModuleForm } from "./module-form";

const iconBtn =
  "flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-primary-50 hover:text-ink disabled:opacity-40 disabled:hover:bg-transparent";

function report(result: ActionState) {
  if (!result.ok && result.message) alert(result.message);
}

export function AddModule({ courseId }: { courseId: string }) {
  const [open, setOpen] = useState(false);
  return open ? (
    <div className="rounded-2xl border border-dashed border-primary/40 bg-primary-50/40 p-4">
      <ModuleForm courseId={courseId} onDone={() => setOpen(false)} />
    </div>
  ) : (
    <Button variant="secondary" onClick={() => setOpen(true)}>
      <Plus className="h-4 w-4" /> Add module
    </Button>
  );
}

export function ModuleHeader({
  courseId,
  module,
  index,
  count,
  basePath,
}: {
  courseId: string;
  module: { id: string; title: string; description: string; lessons: number; minutes: number };
  index: number;
  count: number;
  basePath: string;
}) {
  const [editing, setEditing] = useState(false);
  const [pending, start] = useTransition();
  if (editing) return <ModuleForm courseId={courseId} module={module} onDone={() => setEditing(false)} />;
  return (
    <div className="flex flex-wrap items-start gap-3">
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold uppercase tracking-wide text-primary">Module {index + 1}</p>
        <h3 className="mt-0.5 text-[15px] font-semibold text-ink">{module.title}</h3>
        {module.description ? <p className="mt-0.5 text-[13px] text-muted">{module.description}</p> : null}
        <p className="mt-1 text-xs text-muted">
          {module.lessons} lesson{module.lessons === 1 ? "" : "s"} · {module.minutes} min
        </p>
      </div>
      <div className="flex items-center gap-0.5">
        <button type="button" className={iconBtn} aria-label="Move module up" disabled={pending || index === 0} onClick={() => start(async () => report(await moveModule(module.id, courseId, "up")))}>
          <ArrowUp className="h-4 w-4" />
        </button>
        <button type="button" className={iconBtn} aria-label="Move module down" disabled={pending || index === count - 1} onClick={() => start(async () => report(await moveModule(module.id, courseId, "down")))}>
          <ArrowDown className="h-4 w-4" />
        </button>
        <button type="button" className={iconBtn} aria-label="Edit module" onClick={() => setEditing(true)}>
          <Pencil className="h-4 w-4" />
        </button>
        <button
          type="button"
          className={`${iconBtn} hover:!bg-danger-light hover:!text-danger`}
          aria-label="Delete module"
          disabled={pending}
          onClick={() => {
            if (confirm(`Delete "${module.title}" and all of its lessons?`)) start(async () => report(await deleteModule(module.id, courseId)));
          }}
        >
          <Trash2 className="h-4 w-4" />
        </button>
        <Link href={`${basePath}/lessons/new?module=${module.id}`} className="ml-1 inline-flex h-8 items-center gap-1 rounded-lg bg-primary-light px-2.5 text-xs font-semibold text-primary hover:bg-[#e6e2ff]">
          <Plus className="h-3.5 w-3.5" /> Lesson
        </Link>
      </div>
    </div>
  );
}

export function LessonControls({
  courseId,
  lessonId,
  title,
  index,
  count,
  editHref,
}: {
  courseId: string;
  lessonId: string;
  title: string;
  index: number;
  count: number;
  editHref: string;
}) {
  const [pending, start] = useTransition();
  return (
    <div className="flex shrink-0 items-center gap-0.5">
      <button type="button" className={iconBtn} aria-label="Move lesson up" disabled={pending || index === 0} onClick={() => start(async () => report(await moveLesson(lessonId, courseId, "up")))}>
        <ArrowUp className="h-3.5 w-3.5" />
      </button>
      <button type="button" className={iconBtn} aria-label="Move lesson down" disabled={pending || index === count - 1} onClick={() => start(async () => report(await moveLesson(lessonId, courseId, "down")))}>
        <ArrowDown className="h-3.5 w-3.5" />
      </button>
      <Link href={editHref} className={iconBtn} aria-label="Edit lesson">
        <Pencil className="h-3.5 w-3.5" />
      </Link>
      <button
        type="button"
        className={`${iconBtn} hover:!bg-danger-light hover:!text-danger`}
        aria-label="Delete lesson"
        disabled={pending}
        onClick={() => {
          if (confirm(`Delete lesson "${title}"?`)) start(async () => report(await deleteLesson(lessonId, courseId)));
        }}
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
