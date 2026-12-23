"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { authorize } from "@/lib/auth";
import { fail, ok, parseForm, toActionError, zOptionalText, zOptionalUuid, zText } from "@/lib/actions/helpers";
import { isValidDateKey, localInputToIso } from "@/lib/dates";
import type { ActionState } from "@/lib/types";

const time = z.string().regex(/^\d{2}:\d{2}$/, "Choose a time.");
const dateField = z.string().refine(isValidDateKey, "Choose a date.");

const planSchema = z
  .object({
    id: zOptionalUuid,
    title: zText(160, 1),
    courseId: zOptionalUuid,
    notes: zOptionalText(2000),
    date: dateField,
    startTime: time,
    endTime: time,
  })
  .refine((v) => v.endTime > v.startTime, { path: ["endTime"], message: "End time must be after the start time." });

function revalidatePlanner() {
  revalidatePath("/student/planner");
  revalidatePath("/student/calendar");
  revalidatePath("/student/dashboard");
}

export async function savePlan(_prev: ActionState | null, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(planSchema, formData);
  if (parsed.error) return parsed.error;
  const { id, title, courseId, notes, date, startTime, endTime } = parsed.data;
  try {
    const { user, supabase } = await authorize(["student"]);
    const start = localInputToIso(`${date}T${startTime}`, user.timeZone);
    const end = localInputToIso(`${date}T${endTime}`, user.timeZone);
    if (!start || !end) return fail("Invalid date or time.");
    const row = { title, course_id: courseId, notes, start_time: start, end_time: end };
    const { error } = id
      ? await supabase.from("study_plans").update(row).eq("id", id).eq("student_id", user.id)
      : await supabase.from("study_plans").insert({ ...row, student_id: user.id });
    if (error) throw error;
    revalidatePlanner();
  } catch (error) {
    return toActionError(error);
  }
  redirect(`/student/planner?date=${date}`);
}

export async function setPlanStatus(id: string, status: "planned" | "completed" | "skipped"): Promise<ActionState> {
  if (!z.uuid().safeParse(id).success || !["planned", "completed", "skipped"].includes(status)) return fail("Invalid request.");
  try {
    const { user, supabase } = await authorize(["student"]);
    const { error } = await supabase.from("study_plans").update({ status }).eq("id", id).eq("student_id", user.id);
    if (error) throw error;
    revalidatePlanner();
    return ok(status === "completed" ? "Nice work — session completed!" : "Plan updated.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function deletePlan(id: string): Promise<ActionState> {
  if (!z.uuid().safeParse(id).success) return fail("Invalid plan.");
  try {
    const { user, supabase } = await authorize(["student"]);
    const { error } = await supabase.from("study_plans").delete().eq("id", id).eq("student_id", user.id);
    if (error) throw error;
    revalidatePlanner();
    return ok("Plan deleted.");
  } catch (error) {
    return toActionError(error);
  }
}

// ---------------------------------------------------------------------------
// Goals
// ---------------------------------------------------------------------------

const goalSchema = z
  .object({
    id: zOptionalUuid,
    title: zText(160, 1),
    unit: z.string().trim().max(24).default("%"),
    targetValue: z.coerce.number().positive("Target must be greater than zero.").max(1_000_000),
    currentValue: z.coerce.number().min(0, "Progress cannot be negative.").max(1_000_000).default(0),
    targetDate: dateField,
  })
  .refine((v) => v.currentValue <= v.targetValue, { path: ["currentValue"], message: "Progress cannot exceed the target." });

function revalidateGoals(id?: string) {
  revalidatePath("/student/planner/goals");
  if (id) revalidatePath(`/student/planner/goals/${id}`);
  revalidatePath("/student/dashboard");
  revalidatePath("/student/achievements");
}

async function completedNow(
  supabase: Awaited<ReturnType<typeof authorize>>["supabase"],
  id: string,
  wasCompleted: boolean,
) {
  if (wasCompleted) return false;
  const { data } = await supabase.from("study_goals").select("status").eq("id", id).maybeSingle();
  return data?.status === "completed";
}

export async function saveGoal(_prev: ActionState | null, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(goalSchema, formData);
  if (parsed.error) return parsed.error;
  const { id, title, unit, targetValue, currentValue, targetDate } = parsed.data;
  let goalId = id;
  let celebrate = false;
  try {
    const { user, supabase } = await authorize(["student"]);
    const row = { title, unit: unit || "%", target_value: targetValue, current_value: currentValue, target_date: targetDate };
    if (id) {
      const { data: before } = await supabase.from("study_goals").select("status").eq("id", id).eq("student_id", user.id).maybeSingle();
      if (!before) return fail("Goal not found.");
      const { error } = await supabase.from("study_goals").update(row).eq("id", id).eq("student_id", user.id);
      if (error) throw error;
      celebrate = await completedNow(supabase, id, before.status === "completed");
    } else {
      const { data, error } = await supabase
        .from("study_goals")
        .insert({ ...row, student_id: user.id })
        .select("id, status")
        .single();
      if (error) throw error;
      goalId = data.id;
      celebrate = data.status === "completed";
    }
    revalidateGoals(goalId ?? undefined);
  } catch (error) {
    return toActionError(error);
  }
  redirect(celebrate ? "/student/achievements/celebrate" : `/student/planner/goals/${goalId}`);
}

const progressSchema = z.object({
  id: z.uuid(),
  currentValue: z.coerce.number().min(0, "Progress cannot be negative."),
});

export async function updateGoalProgress(_prev: ActionState | null, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(progressSchema, formData);
  if (parsed.error) return parsed.error;
  const { id, currentValue } = parsed.data;
  let celebrate = false;
  try {
    const { user, supabase } = await authorize(["student"]);
    const { data: before } = await supabase
      .from("study_goals")
      .select("status, target_value")
      .eq("id", id)
      .eq("student_id", user.id)
      .maybeSingle();
    if (!before) return fail("Goal not found.");
    if (before.status === "archived") return fail("Restore this goal before updating it.");
    const value = Math.min(currentValue, Number(before.target_value));
    const { error } = await supabase.from("study_goals").update({ current_value: value }).eq("id", id).eq("student_id", user.id);
    if (error) throw error;
    celebrate = await completedNow(supabase, id, before.status === "completed");
    revalidateGoals(id);
    if (!celebrate) return ok("Progress updated.");
  } catch (error) {
    return toActionError(error);
  }
  redirect("/student/achievements/celebrate");
}

export async function setGoalArchived(id: string, archived: boolean): Promise<ActionState> {
  if (!z.uuid().safeParse(id).success) return fail("Invalid goal.");
  try {
    const { user, supabase } = await authorize(["student"]);
    const { error } = await supabase
      .from("study_goals")
      .update({ status: archived ? "archived" : "active" })
      .eq("id", id)
      .eq("student_id", user.id);
    if (error) throw error;
    revalidateGoals(id);
    return ok(archived ? "Goal archived." : "Goal restored.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function deleteGoal(id: string): Promise<ActionState> {
  if (!z.uuid().safeParse(id).success) return fail("Invalid goal.");
  try {
    const { user, supabase } = await authorize(["student"]);
    const { error } = await supabase.from("study_goals").delete().eq("id", id).eq("student_id", user.id);
    if (error) throw error;
    revalidateGoals();
  } catch (error) {
    return toActionError(error);
  }
  redirect("/student/planner/goals");
}
