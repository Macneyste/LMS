"use client";

import Link from "next/link";
import { useTransition } from "react";
import { Archive, MoreVertical, Pencil, Rocket, Trash2, FilePen } from "lucide-react";
import { deleteCourse, setCourseStatus } from "@/lib/actions/courses";
import { Dropdown, menuItemClass } from "@/components/ui/dropdown";
import type { CourseStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

export function CourseStatusActions({ id, status }: { id: string; status: CourseStatus }) {
  const [pending, start] = useTransition();
  const report = (r: { ok: boolean; message?: string }): void => {
    if (!r.ok && r.message) alert(r.message);
  };
  return (
    <Dropdown
      label="Course actions"
      trigger={({ toggle }) => (
        <button type="button" onClick={toggle} disabled={pending} className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-line bg-card px-3 text-[13px] font-semibold text-ink hover:bg-primary-50">
          <MoreVertical className="h-4 w-4" /> Manage
        </button>
      )}
    >
      {(close) => (
        <>
          <Link href={`/admin/courses/${id}/edit`} className={menuItemClass} onClick={close}>
            <Pencil /> Edit details
          </Link>
          {status !== "active" ? (
            <button type="button" className={menuItemClass} onClick={() => (close(), start(async () => report(await setCourseStatus(id, "active"))))}>
              <Rocket /> Publish
            </button>
          ) : null}
          {status !== "draft" ? (
            <button type="button" className={menuItemClass} onClick={() => (close(), start(async () => report(await setCourseStatus(id, "draft"))))}>
              <FilePen /> Move to draft
            </button>
          ) : null}
          {status !== "archived" ? (
            <button type="button" className={menuItemClass} onClick={() => (close(), start(async () => report(await setCourseStatus(id, "archived"))))}>
              <Archive /> Archive
            </button>
          ) : null}
          <button
            type="button"
            className={cn(menuItemClass, "text-danger hover:text-danger [&>svg]:text-danger")}
            onClick={() => {
              close();
              if (confirm("Delete this course permanently? All modules, lessons, classes, assignments, grades and enrollments will be removed.")) {
                start(async () => report(await deleteCourse(id)));
              }
            }}
          >
            <Trash2 /> Delete course
          </button>
        </>
      )}
    </Dropdown>
  );
}
