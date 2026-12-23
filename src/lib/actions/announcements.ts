"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authorize } from "@/lib/auth";
import { fail, ok, parseForm, toActionError, zOptionalUuid, zText } from "@/lib/actions/helpers";
import type { ActionState } from "@/lib/types";

const schema = z.object({
  courseId: zOptionalUuid,
  title: zText(160, 2),
  content: zText(10000, 1),
});

function revalidateAll() {
  for (const role of ["student", "teacher", "admin"]) {
    revalidatePath(`/${role}/messages`);
    revalidatePath(`/${role}/dashboard`);
  }
}

export async function postAnnouncement(_prev: ActionState | null, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(schema, formData);
  if (parsed.error) return parsed.error;
  const { courseId, title, content } = parsed.data;
  try {
    const { user, supabase } = await authorize(["teacher", "admin"]);
    if (user.profile.role === "teacher" && !courseId) {
      return fail("Choose one of your courses.", { fieldErrors: { courseId: ["Choose a course."] } });
    }
    const { error } = await supabase.from("announcements").insert({ course_id: courseId, author_id: user.id, title, content });
    if (error) throw error;
    revalidateAll();
    return ok(courseId ? "Announcement posted to the course." : "Announcement posted to everyone.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function deleteAnnouncement(id: string): Promise<ActionState> {
  if (!z.uuid().safeParse(id).success) return fail("Invalid announcement.");
  try {
    const { supabase } = await authorize(["teacher", "admin"]);
    const { data, error } = await supabase.from("announcements").delete().eq("id", id).select("id");
    if (error) throw error;
    if (!data?.length) return fail("Announcement not found or you cannot delete it.");
    revalidateAll();
    return ok("Announcement deleted.");
  } catch (error) {
    return toActionError(error);
  }
}
