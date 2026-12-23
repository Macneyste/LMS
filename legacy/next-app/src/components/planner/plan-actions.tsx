"use client";

import Link from "next/link";
import { useTransition } from "react";
import { Check, MoreVertical, Pencil, RotateCcw, SkipForward, Trash2 } from "lucide-react";
import { deletePlan, setPlanStatus } from "@/lib/actions/planner";
import { Dropdown, menuItemClass } from "@/components/ui/dropdown";
import type { PlanStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

export function PlanCheck({ id, status }: { id: string; status: PlanStatus }) {
  const [pending, start] = useTransition();
  const done = status === "completed";
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(async () => void (await setPlanStatus(id, done ? "planned" : "completed")))}
      aria-label={done ? "Mark as not done" : "Mark as done"}
      aria-pressed={done}
      className={cn(
        "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors disabled:opacity-60",
        done ? "border-success bg-success text-white" : "border-line-strong text-transparent hover:border-success",
      )}
    >
      <Check className="h-3.5 w-3.5" strokeWidth={3} />
    </button>
  );
}

export function PlanMenu({ id, status }: { id: string; status: PlanStatus }) {
  const [pending, start] = useTransition();
  return (
    <Dropdown
      label="Plan actions"
      trigger={({ toggle }) => (
        <button
          type="button"
          onClick={toggle}
          disabled={pending}
          aria-label="Plan actions"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-primary-50 hover:text-ink"
        >
          <MoreVertical className="h-4 w-4" />
        </button>
      )}
    >
      {(close) => (
        <>
          <Link href={`/student/planner/${id}/edit`} className={menuItemClass} onClick={close}>
            <Pencil /> Edit
          </Link>
          {status === "planned" ? (
            <button
              type="button"
              className={menuItemClass}
              onClick={() => {
                close();
                start(async () => void (await setPlanStatus(id, "skipped")));
              }}
            >
              <SkipForward /> Skip
            </button>
          ) : (
            <button
              type="button"
              className={menuItemClass}
              onClick={() => {
                close();
                start(async () => void (await setPlanStatus(id, "planned")));
              }}
            >
              <RotateCcw /> Reset to planned
            </button>
          )}
          <button
            type="button"
            className={cn(menuItemClass, "text-danger hover:text-danger [&>svg]:text-danger")}
            onClick={() => {
              close();
              if (confirm("Delete this study plan?")) start(async () => void (await deletePlan(id)));
            }}
          >
            <Trash2 /> Delete
          </button>
        </>
      )}
    </Dropdown>
  );
}
