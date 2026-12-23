"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authorize } from "@/lib/auth";
import { fail, ok, parseForm, toActionError } from "@/lib/actions/helpers";
import type { ActionState } from "@/lib/types";

const schema = z.object({
  assignmentId: z.uuid(),
  submissionText: z.string().trim().max(20000, "Keep your answer under 20,000 characters.").optional().default(""),
  fileRef: z.string().max(500).optional().default(""),
  progress: z.coerce.number().int().min(0).max(100).default(0),
  intent: z.enum(["draft", "submit"]),
});

export async function saveSubmission(_prev: ActionState | null, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(schema, formData);
  if (parsed.error) return parsed.error;
  const { assignmentId, submissionText, fileRef, progress, intent } = parsed.data;

  try {
    const { user, supabase } = await authorize(["student"]);
    if (fileRef && !fileRef.startsWith(`submissions/${assignmentId}/${user.id}/`)) {
      return fail("The uploaded file does not belong to this assignment.");
    }
    if (intent === "submit" && !submissionText && !fileRef) {
      return fail("Add an answer or attach a file before submitting.");
    }

    const { data: existing } = await supabase
      .from("submissions")
      .select("id, status")
      .eq("assignment_id", assignmentId)
      .eq("student_id", user.id)
      .maybeSingle();
    if (existing?.status === "graded") return fail("This assignment has already been graded.");

    const row = {
      assignment_id: assignmentId,
      student_id: user.id,
      submission_text: submissionText,
      file_url: fileRef || null,
      progress_percentage: intent === "submit" ? 100 : progress,
      status: intent === "submit" ? ("submitted" as const) : ("in_progress" as const),
      submitted_at: intent === "submit" ? new Date().toISOString() : null,
    };

    const { error } = existing
      ? await supabase.from("submissions").update(row).eq("id", existing.id)
      : await supabase.from("submissions").insert(row);
    if (error) throw error;

    revalidatePath("/student/assignments");
    revalidatePath(`/student/assignments/${assignmentId}`);
    revalidatePath("/student/dashboard");
    return ok(intent === "submit" ? "Assignment submitted. Good luck!" : "Draft saved.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function withdrawSubmission(assignmentId: string): Promise<ActionState> {
  if (!z.uuid().safeParse(assignmentId).success) return fail("Invalid assignment.");
  try {
    const { user, supabase } = await authorize(["student"]);
    const { data, error } = await supabase
      .from("submissions")
      .update({ status: "in_progress", submitted_at: null, progress_percentage: 90 })
      .eq("assignment_id", assignmentId)
      .eq("student_id", user.id)
      .eq("status", "submitted")
      .select("id");
    if (error) throw error;
    if (!data?.length) return fail("This submission can no longer be changed.");
    revalidatePath(`/student/assignments/${assignmentId}`);
    revalidatePath("/student/assignments");
    return ok("Submission withdrawn — you can edit and resubmit it.");
  } catch (error) {
    return toActionError(error);
  }
}
