"use client";

import { useActionState, useState } from "react";
import { saveAttendance } from "@/lib/actions/attendance";
import { Avatar } from "@/components/ui/avatar";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import type { AttendanceStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const options: { value: AttendanceStatus; label: string; active: string }[] = [
  { value: "present", label: "Present", active: "bg-success text-white border-success" },
  { value: "late", label: "Late", active: "bg-warning text-white border-warning" },
  { value: "absent", label: "Absent", active: "bg-danger text-white border-danger" },
  { value: "excused", label: "Excused", active: "bg-info text-white border-info" },
];

export function AttendanceRoster({
  classId,
  students,
}: {
  classId: string;
  students: { id: string; full_name: string; avatar_url: string | null; status: AttendanceStatus | null }[];
}) {
  const [state, action] = useActionState(saveAttendance, null);
  const [marks, setMarks] = useState<Record<string, AttendanceStatus>>(() =>
    Object.fromEntries(students.map((s) => [s.id, s.status ?? "present"])),
  );
  const count = (status: AttendanceStatus) => Object.values(marks).filter((m) => m === status).length;
  const setAll = (status: AttendanceStatus) => setMarks(Object.fromEntries(students.map((s) => [s.id, status])));

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="classId" value={classId} />
      <FormMessage state={state} />
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-background p-3 text-xs">
        <div className="flex flex-wrap gap-3 font-medium text-ink-soft">
          {options.map((o) => (
            <span key={o.value}>
              {o.label}: <b className="text-ink">{count(o.value)}</b>
            </span>
          ))}
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => setAll("present")} className="rounded-lg px-2.5 py-1 font-semibold text-success-600 hover:bg-success-light">
            All present
          </button>
          <button type="button" onClick={() => setAll("absent")} className="rounded-lg px-2.5 py-1 font-semibold text-danger hover:bg-danger-light">
            All absent
          </button>
        </div>
      </div>
      <ul className="divide-y divide-line/70 rounded-2xl border border-line/70 bg-card">
        {students.map((s) => (
          <li key={s.id} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <Avatar name={s.full_name} src={s.avatar_url} size={36} />
              <p className="truncate text-sm font-semibold text-ink">{s.full_name}</p>
              {s.status == null ? <span className="text-[10px] font-medium text-muted">not marked</span> : null}
            </div>
            <input type="hidden" name={`status:${s.id}`} value={marks[s.id]} />
            <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label={`Attendance for ${s.full_name}`}>
              {options.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  role="radio"
                  aria-checked={marks[s.id] === o.value}
                  onClick={() => setMarks((m) => ({ ...m, [s.id]: o.value }))}
                  className={cn(
                    "rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors",
                    marks[s.id] === o.value ? o.active : "border-line text-muted hover:border-line-strong hover:text-ink",
                  )}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
      <SubmitButton pendingLabel="Saving…">Save attendance</SubmitButton>
    </form>
  );
}
