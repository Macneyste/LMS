"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authorize } from "@/lib/auth";
import { fail, ok, toActionError } from "@/lib/actions/helpers";
import type { ActionState } from "@/lib/types";

const progressSchema = z.object({
  lessonId: z.uuid(),
  percent: z.number().min(0).max(100),
  position: z.number().int().min(0).max(60 * 60 * 24),
});

/** Saves video progress. Progress never moves backwards. */
export async function saveLessonProgress(input: { lessonId: string; percent: number; position: number }): Promise<ActionState> {
  const parsed = progressSchema.safeParse(input);
  if (!parsed.success) return fail("Invalid progress.");
  try {
    const { user, supabase } = await authorize(["student"]);
    const { lessonId, percent, position } = parsed.data;
    const { data: existing } = await supabase
      .from("lesson_progress")
      .select("id, progress_percentage, completed")
      .eq("student_id", user.id)
      .eq("lesson_id", lessonId)
      .maybeSingle();

    if (existing) {
      const next = Math.max(Number(existing.progress_percentage), Math.round(percent));
      const { error } = await supabase
        .from("lesson_progress")
        .update({ progress_percentage: existing.completed ? 100 : next, last_position: position })
        .eq("id", existing.id);
      if (error) throw error;
    } else {
      const { error } = await supabase.from("lesson_progress").insert({
        student_id: user.id,
        lesson_id: lessonId,
        progress_percentage: Math.round(percent),
        last_position: position,
      });
      if (error) throw error;
    }
    return ok();
  } catch (error) {
    return toActionError(error);
  }
}

export async function completeLesson(lessonId: string, courseId: string): Promise<ActionState> {
  if (!z.uuid().safeParse(lessonId).success) return fail("Invalid lesson.");
  try {
    const { user, supabase } = await authorize(["student"]);
    const { error } = await supabase.from("lesson_progress").upsert(
      { student_id: user.id, lesson_id: lessonId, progress_percentage: 100, completed: true },
      { onConflict: "student_id,lesson_id" },
    );
    if (error) throw error;
    revalidatePath(`/student/courses/${courseId}`);
    revalidatePath("/student/dashboard");
    return ok("Lesson completed — nice work!");
  } catch (error) {
    return toActionError(error);
  }
}
