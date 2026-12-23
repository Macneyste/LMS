"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { authorize } from "@/lib/auth";
import { fail, ok, parseForm, toActionError, zOptionalText, zOptionalUuid, zText } from "@/lib/actions/helpers";
import { isValidDateKey, localInputToIso } from "@/lib/dates";
import type { ActionState } from "@/lib/types";
import { isExternalUrl } from "@/lib/utils";

function revalidateClasses(id?: string) {
  for (const role of ["student", "teacher", "admin"]) {
    revalidatePath(`/${role}/live-classes`);
    if (id) revalidatePath(`/${role}/live-classes/${id}`);
    revalidatePath(`/${role}/calendar`);
    revalidatePath(`/${role}/dashboard`);
  }
  revalidatePath("/student/planner");
}

const time = z.string().regex(/^\d{2}:\d{2}$/, "Choose a time.");

const classSchema = z
  .object({
    id: zOptionalUuid,
    courseId: z.uuid("Choose a course."),
    teacherId: zOptionalUuid,
    title: zText(160, 2),
    description: zOptionalText(4000),
    date: z.string().refine(isValidDateKey, "Choose a date."),
    startTime: time,
    endTime: time,
    meetingUrl: z.string().trim().max(1000).optional().default(""),
  })
  .refine((v) => v.endTime > v.startTime, { path: ["endTime"], message: "End time must be after the start time." })
  .refine((v) => !v.meetingUrl || isExternalUrl(v.meetingUrl), { path: ["meetingUrl"], message: "Enter a valid meeting URL." });

export async function saveClass(_prev: ActionState | null, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(classSchema, formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  let id = v.id;
  let role = "teacher";
  try {
    const { user, supabase } = await authorize(["teacher", "admin"]);
    role = user.profile.role;
    const start = localInputToIso(`${v.date}T${v.startTime}`, user.timeZone);
    const end = localInputToIso(`${v.date}T${v.endTime}`, user.timeZone);
    if (!start || !end) return fail("Invalid date or time.");

    let teacherId: string | null = user.profile.role === "teacher" ? user.id : v.teacherId;
    if (teacherId) {
      const { data: assigned } = await supabase.from("course_teachers").select("id").eq("course_id", v.courseId).eq("teacher_id", teacherId).maybeSingle();
      if (!assigned) {
        return user.profile.role === "teacher"
          ? fail("You can only schedule classes for your assigned courses.")
          : fail("That teacher is not assigned to this course.", { fieldErrors: { teacherId: ["Choose a teacher assigned to this course."] } });
      }
    } else teacherId = null;

    const row = {
      course_id: v.courseId,
      teacher_id: teacherId,
      title: v.title,
      description: v.description,
      start_time: start,
      end_time: end,
      meeting_url: v.meetingUrl || null,
    };
    if (id) {
      const { data, error } = await supabase.from("live_classes").update(row).eq("id", id).select("id");
      if (error) throw error;
      if (!data?.length) return fail("Class not found or you cannot edit it.");
    } else {
      const { data, error } = await supabase.from("live_classes").insert({ ...row, status: "scheduled" }).select("id").single();
      if (error) throw error;
      id = data.id as string;
    }
    revalidateClasses(id ?? undefined);
  } catch (error) {
    return toActionError(error);
  }
  redirect(`/${role}/live-classes/${id}`);
}

function meetingLink(code: string) {
  const slug = code.replace(/[^A-Za-z0-9]/g, "") || "Class";
  return `https://meet.jit.si/Learnova-${slug}-${randomBytes(6).toString("hex")}`;
}

export async function setClassStatus(id: string, action: "start" | "end" | "cancel" | "restore"): Promise<ActionState> {
  if (!z.uuid().safeParse(id).success || !["start", "end", "cancel", "restore"].includes(action)) return fail("Invalid request.");
  try {
    const { supabase } = await authorize(["teacher", "admin"]);
    const { data: current } = await supabase.from("live_classes").select("id, meeting_url, status, course:courses(code)").eq("id", id).maybeSingle();
    if (!current) return fail("Class not found.");
    const update: Record<string, unknown> = {};
    if (action === "start") {
      update.status = "live";
      if (!current.meeting_url) update.meeting_url = meetingLink((current.course as unknown as { code: string } | null)?.code ?? "Class");
    } else if (action === "end") update.status = "completed";
    else if (action === "cancel") update.status = "cancelled";
    else update.status = "scheduled";
    const { data, error } = await supabase.from("live_classes").update(update).eq("id", id).select("id");
    if (error) throw error;
    if (!data?.length) return fail("You cannot change this class.");
    revalidateClasses(id);
    return ok(
      action === "start" ? "Class is live — students can join now." : action === "end" ? "Class ended." : action === "cancel" ? "Class cancelled." : "Class restored.",
    );
  } catch (error) {
    return toActionError(error);
  }
}

const recordingSchema = z.object({
  id: z.uuid(),
  courseId: z.uuid(),
  recordingRef: z.string().trim().max(1000).optional().default(""),
  recordingUrl: z.string().trim().max(1000).optional().default(""),
  remove: z.string().optional(),
});

export async function saveRecording(_prev: ActionState | null, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(recordingSchema, formData);
  if (parsed.error) return parsed.error;
  const { id, courseId, recordingRef, recordingUrl, remove } = parsed.data;
  if (remove !== "1") {
    if (!recordingRef && !recordingUrl) return fail("Upload a recording or paste a link.");
    if (recordingUrl && !recordingRef && !isExternalUrl(recordingUrl)) return fail("Enter a valid recording URL.");
    if (recordingRef && !recordingRef.startsWith(`course-files/${courseId}/`)) return fail("Invalid recording upload.");
  }
  try {
    const { supabase } = await authorize(["teacher", "admin"]);
    const { data, error } = await supabase
      .from("live_classes")
      .update({ recording_url: remove === "1" ? null : recordingRef || recordingUrl })
      .eq("id", id)
      .eq("course_id", courseId)
      .select("id");
    if (error) throw error;
    if (!data?.length) return fail("You cannot change this class.");
    revalidateClasses(id);
    return ok(remove === "1" ? "Recording removed." : "Recording saved. Students can watch it under Recorded.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function deleteClass(id: string): Promise<ActionState> {
  if (!z.uuid().safeParse(id).success) return fail("Invalid class.");
  let role = "teacher";
  try {
    const { user, supabase } = await authorize(["teacher", "admin"]);
    role = user.profile.role;
    const { data, error } = await supabase.from("live_classes").delete().eq("id", id).select("id");
    if (error) throw error;
    if (!data?.length) return fail("Class not found or you cannot delete it.");
    revalidateClasses();
  } catch (error) {
    return toActionError(error);
  }
  redirect(`/${role}/live-classes`);
}
