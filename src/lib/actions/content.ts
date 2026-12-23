"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { authorize } from "@/lib/auth";
import { fail, ok, parseForm, toActionError, zOptionalText, zOptionalUuid, zText } from "@/lib/actions/helpers";
import type { ActionState } from "@/lib/types";
import { isExternalUrl } from "@/lib/utils";

function revalidateCourse(courseId: string) {
  for (const role of ["student", "teacher", "admin"]) {
    revalidatePath(`/${role}/courses/${courseId}`, "layout");
    revalidatePath(`/${role}/courses`);
  }
}

async function canManage(supabase: Awaited<ReturnType<typeof authorize>>["supabase"], courseId: string) {
  const { data } = await supabase.rpc("can_manage_course", { p_course: courseId });
  return Boolean(data);
}

// ---------------------------------------------------------------------------
// Modules
// ---------------------------------------------------------------------------

const moduleSchema = z.object({
  id: zOptionalUuid,
  courseId: z.uuid(),
  title: zText(160, 1),
  description: zOptionalText(2000),
});

export async function saveModule(_prev: ActionState | null, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(moduleSchema, formData);
  if (parsed.error) return parsed.error;
  const { id, courseId, title, description } = parsed.data;
  try {
    const { supabase } = await authorize(["teacher", "admin"]);
    if (!(await canManage(supabase, courseId))) return fail("You can only edit courses assigned to you.");
    if (id) {
      const { error } = await supabase.from("modules").update({ title, description }).eq("id", id).eq("course_id", courseId);
      if (error) throw error;
    } else {
      const { data: last } = await supabase
        .from("modules")
        .select("position")
        .eq("course_id", courseId)
        .order("position", { ascending: false })
        .limit(1)
        .maybeSingle();
      const { error } = await supabase.from("modules").insert({ course_id: courseId, title, description, position: (last?.position ?? -1) + 1 });
      if (error) throw error;
    }
    revalidateCourse(courseId);
    return ok(id ? "Module updated." : "Module added.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function deleteModule(id: string, courseId: string): Promise<ActionState> {
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(courseId).success) return fail("Invalid module.");
  try {
    const { supabase } = await authorize(["teacher", "admin"]);
    const { data, error } = await supabase.from("modules").delete().eq("id", id).eq("course_id", courseId).select("id");
    if (error) throw error;
    if (!data?.length) return fail("Module not found or you cannot delete it.");
    revalidateCourse(courseId);
    return ok("Module deleted.");
  } catch (error) {
    return toActionError(error);
  }
}

/** Swap a module (or lesson) with its neighbour. */
async function swap(
  supabase: Awaited<ReturnType<typeof authorize>>["supabase"],
  table: "modules" | "lessons",
  parentColumn: "course_id" | "module_id",
  id: string,
  direction: "up" | "down",
) {
  const { data: item } = await supabase.from(table).select(`id, position, ${parentColumn}`).eq("id", id).maybeSingle();
  if (!item) return false;
  const row = item as unknown as { id: string; position: number } & Record<string, string>;
  const { data: siblings } = await supabase.from(table).select("id, position").eq(parentColumn, row[parentColumn]).order("position").order("created_at");
  const list = (siblings ?? []) as { id: string; position: number }[];
  const index = list.findIndex((s) => s.id === id);
  const target = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= list.length) return true;
  [list[index], list[target]] = [list[target], list[index]];
  for (const [position, entry] of list.entries()) {
    if (entry.position !== position) {
      const { error } = await supabase.from(table).update({ position }).eq("id", entry.id);
      if (error) throw error;
    }
  }
  return true;
}

export async function moveModule(id: string, courseId: string, direction: "up" | "down"): Promise<ActionState> {
  if (!z.uuid().safeParse(id).success) return fail("Invalid module.");
  try {
    const { supabase } = await authorize(["teacher", "admin"]);
    if (!(await canManage(supabase, courseId))) return fail("You can only edit courses assigned to you.");
    await swap(supabase, "modules", "course_id", id, direction === "up" ? "up" : "down");
    revalidateCourse(courseId);
    return ok();
  } catch (error) {
    return toActionError(error);
  }
}

// ---------------------------------------------------------------------------
// Lessons
// ---------------------------------------------------------------------------

const lessonSchema = z.object({
  id: zOptionalUuid,
  courseId: z.uuid(),
  moduleId: z.uuid("Choose a module."),
  title: zText(160, 1),
  content: zOptionalText(50000),
  videoRef: z.string().trim().max(1000).optional().default(""),
  videoUrl: z.string().trim().max(1000).optional().default(""),
  duration: z.coerce.number().int().min(0, "Duration cannot be negative.").max(1440, "Keep lessons under 24 hours."),
  returnTo: z.string().optional(),
});

export async function saveLesson(_prev: ActionState | null, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(lessonSchema, formData);
  if (parsed.error) return parsed.error;
  const { id, courseId, moduleId, title, content, videoRef, videoUrl, duration, returnTo } = parsed.data;
  if (videoUrl && !isExternalUrl(videoUrl)) return fail("Video links must start with http:// or https://", { fieldErrors: { videoUrl: ["Enter a valid URL."] } });
  if (videoRef && !videoRef.startsWith(`course-files/${courseId}/`)) return fail("The uploaded video does not belong to this course.");
  const video = videoRef || videoUrl || null;
  try {
    const { supabase } = await authorize(["teacher", "admin"]);
    if (!(await canManage(supabase, courseId))) return fail("You can only edit courses assigned to you.");
    const { data: mod } = await supabase.from("modules").select("course_id").eq("id", moduleId).maybeSingle();
    if (mod?.course_id !== courseId) return fail("Choose a module from this course.");
    const row = { module_id: moduleId, title, content, video_url: video, duration };
    if (id) {
      const { data: existing } = await supabase.from("lessons").select("module_id, position").eq("id", id).maybeSingle();
      if (!existing) return fail("Lesson not found.");
      let position = existing.position as number;
      if (existing.module_id !== moduleId) {
        const { count } = await supabase.from("lessons").select("id", { count: "exact", head: true }).eq("module_id", moduleId);
        position = count ?? 0;
      }
      const { error } = await supabase.from("lessons").update({ ...row, position }).eq("id", id);
      if (error) throw error;
    } else {
      const { count } = await supabase.from("lessons").select("id", { count: "exact", head: true }).eq("module_id", moduleId);
      const { error } = await supabase.from("lessons").insert({ ...row, position: count ?? 0 });
      if (error) throw error;
    }
    revalidateCourse(courseId);
  } catch (error) {
    return toActionError(error);
  }
  redirect(returnTo && returnTo.startsWith("/") && !returnTo.startsWith("//") ? returnTo : "/");
}

export async function deleteLesson(id: string, courseId: string): Promise<ActionState> {
  if (!z.uuid().safeParse(id).success) return fail("Invalid lesson.");
  try {
    const { supabase } = await authorize(["teacher", "admin"]);
    const { data, error } = await supabase.from("lessons").delete().eq("id", id).select("video_url");
    if (error) throw error;
    if (!data?.length) return fail("Lesson not found or you cannot delete it.");
    const video = data[0].video_url as string | null;
    if (video?.startsWith("course-files/")) await supabase.storage.from("course-files").remove([video.slice("course-files/".length)]);
    revalidateCourse(courseId);
    return ok("Lesson deleted.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function moveLesson(id: string, courseId: string, direction: "up" | "down"): Promise<ActionState> {
  if (!z.uuid().safeParse(id).success) return fail("Invalid lesson.");
  try {
    const { supabase } = await authorize(["teacher", "admin"]);
    if (!(await canManage(supabase, courseId))) return fail("You can only edit courses assigned to you.");
    await swap(supabase, "lessons", "module_id", id, direction === "up" ? "up" : "down");
    revalidateCourse(courseId);
    return ok();
  } catch (error) {
    return toActionError(error);
  }
}
