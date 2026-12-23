"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { authorize } from "@/lib/auth";
import { fail, ok, parseForm, toActionError, zOptionalText, zOptionalUuid, zText } from "@/lib/actions/helpers";
import { isValidDateKey, localInputToIso } from "@/lib/dates";
import type { ActionState } from "@/lib/types";
import { isExternalUrl } from "@/lib/utils";

function revalidateAssignments(id?: string) {
  for (const role of ["student", "teacher", "admin"]) {
    revalidatePath(`/${role}/assignments`);
    if (id) revalidatePath(`/${role}/assignments/${id}`);
    revalidatePath(`/${role}/dashboard`);
    revalidatePath(`/${role}/calendar`);
    revalidatePath(`/${role}/grades`);
  }
}

const assignmentSchema = z
  .object({
    id: zOptionalUuid,
    courseId: z.uuid("Choose a course."),
    title: zText(160, 2),
    description: zOptionalText(10000),
    dueDate: z.string().refine(isValidDateKey, "Choose a due date."),
    dueTime: z.string().regex(/^\d{2}:\d{2}$/, "Choose a time."),
    priority: z.enum(["low", "medium", "high"]),
    totalMarks: z.coerce.number().positive("Total marks must be greater than zero.").max(1000),
    attachmentRef: z.string().trim().max(1000).optional().default(""),
    attachmentUrl: z.string().trim().max(1000).optional().default(""),
  })
  .refine((v) => !v.attachmentUrl || isExternalUrl(v.attachmentUrl), { path: ["attachmentUrl"], message: "Enter a valid URL." });

export async function saveAssignment(_prev: ActionState | null, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(assignmentSchema, formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  if (v.attachmentRef && !v.attachmentRef.startsWith(`course-files/${v.courseId}/`)) return fail("The attachment does not belong to this course.");
  let id = v.id;
  let role = "teacher";
  try {
    const { user, supabase } = await authorize(["teacher", "admin"]);
    role = user.profile.role;
    const due = localInputToIso(`${v.dueDate}T${v.dueTime}`, user.timeZone);
    if (!due) return fail("Invalid due date.");
    const row = {
      course_id: v.courseId,
      title: v.title,
      description: v.description,
      due_date: due,
      priority: v.priority,
      total_marks: v.totalMarks,
      attachment_url: v.attachmentRef || v.attachmentUrl || null,
    };
    if (id) {
      const { data: graded } = await supabase.from("grades").select("marks, submission:submissions!inner(assignment_id)").eq("submission.assignment_id", id).order("marks", { ascending: false }).limit(1);
      const highest = Number(graded?.[0]?.marks ?? 0);
      if (highest > v.totalMarks) {
        return fail(`A student already has ${highest} marks — total marks cannot be lower than that.`, { fieldErrors: { totalMarks: [`At least ${highest}.`] } });
      }
      const { data, error } = await supabase.from("assignments").update(row).eq("id", id).select("id");
      if (error) throw error;
      if (!data?.length) return fail("Assignment not found or you cannot edit it.");
    } else {
      const { data, error } = await supabase
        .from("assignments")
        .insert({ ...row, teacher_id: user.profile.role === "teacher" ? user.id : null })
        .select("id")
        .single();
      if (error) throw error;
      id = data.id as string;
    }
    revalidateAssignments(id ?? undefined);
  } catch (error) {
    return toActionError(error);
  }
  redirect(`/${role}/assignments/${id}`);
}

export async function deleteAssignment(id: string): Promise<ActionState> {
  if (!z.uuid().safeParse(id).success) return fail("Invalid assignment.");
  let role = "teacher";
  try {
    const { user, supabase } = await authorize(["teacher", "admin"]);
    role = user.profile.role;
    const { data, error } = await supabase.from("assignments").delete().eq("id", id).select("id");
    if (error) throw error;
    if (!data?.length) return fail("Assignment not found or you cannot delete it.");
    revalidateAssignments();
  } catch (error) {
    return toActionError(error);
  }
  redirect(`/${role}/assignments`);
}

const gradeSchema = z.object({
  submissionId: z.uuid(),
  marks: z.coerce.number().min(0, "Marks cannot be negative."),
  feedback: zOptionalText(10000),
});

export async function gradeSubmission(_prev: ActionState | null, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(gradeSchema, formData);
  if (parsed.error) return parsed.error;
  const { submissionId, marks, feedback } = parsed.data;
  try {
    const { user, supabase } = await authorize(["teacher", "admin"]);
    const { data: submission } = await supabase
      .from("submissions")
      .select("id, status, assignment:assignments(id, course_id, total_marks)")
      .eq("id", submissionId)
      .maybeSingle();
    const assignment = submission?.assignment as unknown as { id: string; course_id: string; total_marks: number } | null;
    if (!submission || !assignment) return fail("Submission not found.");
    if (submission.status === "in_progress") return fail("This submission hasn't been handed in yet.");
    if (marks > Number(assignment.total_marks)) {
      return fail(`Marks cannot exceed ${Number(assignment.total_marks)}.`, { fieldErrors: { marks: [`Maximum ${Number(assignment.total_marks)}.`] } });
    }
    const { data: existing } = await supabase.from("grades").select("id").eq("submission_id", submissionId).maybeSingle();
    const { error } = existing
      ? await supabase.from("grades").update({ marks, feedback, teacher_id: user.id }).eq("id", existing.id)
      : await supabase.from("grades").insert({ submission_id: submissionId, course_id: assignment.course_id, marks, feedback, teacher_id: user.id });
    if (error) throw error;
    revalidateAssignments(assignment.id);
    return ok(existing ? "Grade updated." : "Graded — the student has been notified.");
  } catch (error) {
    return toActionError(error);
  }
}

/** Send a submission back to the student for changes (removes any grade). */
export async function returnSubmission(submissionId: string): Promise<ActionState> {
  if (!z.uuid().safeParse(submissionId).success) return fail("Invalid submission.");
  try {
    const { supabase } = await authorize(["teacher", "admin"]);
    await supabase.from("grades").delete().eq("submission_id", submissionId);
    const { data, error } = await supabase
      .from("submissions")
      .update({ status: "in_progress", submitted_at: null })
      .eq("id", submissionId)
      .select("assignment_id");
    if (error) throw error;
    if (!data?.length) return fail("Submission not found or you cannot change it.");
    revalidateAssignments(data[0].assignment_id as string);
    return ok("Returned to the student for revision.");
  } catch (error) {
    return toActionError(error);
  }
}
