"use client";

import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { CalendarCheck2, CircleStop, Pencil, Play, RotateCcw, Trash2, XCircle } from "lucide-react";
import { deleteClass, saveRecording, setClassStatus } from "@/lib/actions/classes";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FileUpload } from "@/components/ui/file-upload";
import { Input } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionState } from "@/lib/types";
import { cn, isExternalUrl } from "@/lib/utils";

export function ClassManagePanel({
  id,
  courseId,
  state,
  status,
  recordingUrl,
  editHref,
  attendanceHref,
}: {
  id: string;
  courseId: string;
  state: "scheduled" | "live" | "completed" | "cancelled";
  status: string;
  recordingUrl: string | null;
  editHref: string;
  attendanceHref: string;
}) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionState | null>(null);
  const run = (action: "start" | "end" | "cancel" | "restore") => start(async () => setResult(await setClassStatus(id, action)));
  const [recState, recAction] = useActionState(saveRecording, null);
  const [mode, setMode] = useState<"upload" | "link">(recordingUrl && isExternalUrl(recordingUrl) ? "link" : "upload");

  return (
    <div className="space-y-5">
      <Card className="p-5">
        <p className="mb-3 text-sm font-semibold text-ink">Manage class</p>
        <FormMessage state={result} className="mb-3" />
        <div className="grid gap-2">
          {state === "scheduled" ? (
            <Button disabled={pending} onClick={() => run("start")}>
              <Play className="h-4 w-4" /> Start class
            </Button>
          ) : null}
          {state === "live" ? (
            <Button variant="danger" disabled={pending} onClick={() => run("end")}>
              <CircleStop className="h-4 w-4" /> End class
            </Button>
          ) : null}
          <Link href={attendanceHref} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-line bg-card text-sm font-semibold text-ink hover:bg-primary-50">
            <CalendarCheck2 className="h-4 w-4" /> Take attendance
          </Link>
          {status !== "completed" ? (
            <Link href={editHref} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-line bg-card text-sm font-semibold text-ink hover:bg-primary-50">
              <Pencil className="h-4 w-4" /> Edit details
            </Link>
          ) : null}
          {status === "scheduled" ? (
            <Button variant="ghost" disabled={pending} onClick={() => confirm("Cancel this class? Students will be notified.") && run("cancel")}>
              <XCircle className="h-4 w-4" /> Cancel class
            </Button>
          ) : null}
          {status === "cancelled" ? (
            <Button variant="outline" disabled={pending} onClick={() => run("restore")}>
              <RotateCcw className="h-4 w-4" /> Restore class
            </Button>
          ) : null}
          <Button
            variant="ghost"
            disabled={pending}
            className="text-danger hover:bg-danger-light hover:text-danger"
            onClick={() => {
              if (confirm("Delete this class permanently? Attendance records for it will be removed.")) start(async () => setResult(await deleteClass(id)));
            }}
          >
            <Trash2 className="h-4 w-4" /> Delete class
          </Button>
        </div>
      </Card>

      <Card className="p-5">
        <p className="mb-3 text-sm font-semibold text-ink">Recording</p>
        <form action={recAction} className="space-y-3">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="courseId" value={courseId} />
          <FormMessage state={recState} />
          <div className="inline-flex rounded-xl border border-line bg-background p-1 text-xs font-semibold">
            {(["upload", "link"] as const).map((m) => (
              <button key={m} type="button" onClick={() => setMode(m)} className={cn("rounded-lg px-3 py-1.5", mode === m ? "bg-card text-primary shadow-card" : "text-muted")}>
                {m === "upload" ? "Upload" : "Link"}
              </button>
            ))}
          </div>
          {mode === "upload" ? (
            <FileUpload
              name="recordingRef"
              bucket="course-files"
              folder={`${courseId}/recordings`}
              accept="video/*"
              defaultValue={recordingUrl && !isExternalUrl(recordingUrl) ? recordingUrl : null}
              label="Upload recording"
              hint="MP4 or WebM up to 50 MB"
            />
          ) : (
            <Input name="recordingUrl" type="url" placeholder="https://" defaultValue={recordingUrl && isExternalUrl(recordingUrl) ? recordingUrl : ""} aria-label="Recording URL" />
          )}
          <div className="flex gap-2">
            <SubmitButton size="sm" pendingLabel="Saving…">
              Save recording
            </SubmitButton>
            {recordingUrl ? (
              <SubmitButton size="sm" variant="ghost" name="remove" value="1" pendingLabel="Removing…">
                Remove
              </SubmitButton>
            ) : null}
          </div>
        </form>
      </Card>
    </div>
  );
}
