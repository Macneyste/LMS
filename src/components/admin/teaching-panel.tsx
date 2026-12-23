"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Plus, X } from "lucide-react";
import { assignTeacher, unassignTeacher } from "@/lib/actions/courses";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import type { ActionState } from "@/lib/types";

/**
 * Teacher ↔ course assignments. `mode="course"` lists a course's teachers and
 * lets you add one; `mode="teacher"` lists a teacher's courses.
 */
export function TeachingPanel({
  mode,
  ownerId,
  title,
  assigned,
  options,
}: {
  mode: "course" | "teacher";
  ownerId: string;
  title: string;
  assigned: { id: string; label: string; sublabel?: string; avatar?: string | null; href: string }[];
  options: { id: string; label: string }[];
}) {
  const [pick, setPick] = useState("");
  const [result, setResult] = useState<ActionState | null>(null);
  const [pending, start] = useTransition();
  const taken = new Set(assigned.map((a) => a.id));
  const available = options.filter((o) => !taken.has(o.id));
  const pair = (otherId: string) => (mode === "course" ? ([ownerId, otherId] as const) : ([otherId, ownerId] as const));

  return (
    <Card className="p-5">
      <p className="mb-3 text-sm font-semibold text-ink">{title}</p>
      <FormMessage state={result} className="mb-3" />
      <ul className="space-y-2">
        {assigned.map((a) => (
          <li key={a.id} className="flex items-center gap-3 rounded-xl border border-line/70 px-3 py-2">
            {mode === "course" ? <Avatar name={a.label} src={a.avatar} size={30} /> : null}
            <Link href={a.href} className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-semibold text-ink hover:text-primary">{a.label}</span>
              {a.sublabel ? <span className="block truncate text-[11px] text-muted">{a.sublabel}</span> : null}
            </Link>
            <button
              type="button"
              disabled={pending}
              aria-label={`Remove ${a.label}`}
              onClick={() => {
                if (confirm(`Remove ${a.label}?`)) start(async () => setResult(await unassignTeacher(...pair(a.id))));
              }}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-muted hover:bg-danger-light hover:text-danger"
            >
              <X className="h-4 w-4" />
            </button>
          </li>
        ))}
        {assigned.length === 0 ? <li className="text-sm text-muted">{mode === "course" ? "No teacher assigned yet." : "Not assigned to any course."}</li> : null}
      </ul>
      {available.length ? (
        <div className="mt-4 flex gap-2">
          <Select value={pick} onChange={(e) => setPick(e.target.value)} aria-label={mode === "course" ? "Teacher to assign" : "Course to assign"} className="flex-1">
            <option value="">{mode === "course" ? "Choose a teacher…" : "Choose a course…"}</option>
            {available.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </Select>
          <Button
            disabled={!pick || pending}
            onClick={() =>
              start(async () => {
                setResult(await assignTeacher(...pair(pick)));
                setPick("");
              })
            }
          >
            <Plus className="h-4 w-4" /> Assign
          </Button>
        </div>
      ) : null}
    </Card>
  );
}
