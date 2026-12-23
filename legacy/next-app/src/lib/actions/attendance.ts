"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authorize } from "@/lib/auth";
import { fail, ok, toActionError } from "@/lib/actions/helpers";
import type { ActionState, AttendanceStatus } from "@/lib/types";

const statuses: AttendanceStatus[] = ["present", "absent", "late", "excused"];

/** Saves the whole roster for one live class (insert or update per student). */
export async function saveAttendance(_prev: ActionState | null, formData: FormData): Promise<ActionState> {
  const classId = String(formData.get("classId") ?? "");
  if (!z.uuid().safeParse(classId).success) return fail("Invalid class.");
  const entries: { studentId: string; status: AttendanceStatus }[] = [];
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("status:")) continue;
    const studentId = key.slice("status:".length);
    if (!z.uuid().safeParse(studentId).success || !statuses.includes(value as AttendanceStatus)) continue;
    entries.push({ studentId, status: value as AttendanceStatus });
  }
  if (!entries.length) return fail("Mark at least one student.");
  try {
    const { user, supabase } = await authorize(["teacher", "admin"]);
    const { data: cls } = await supabase.from("live_classes").select("id, course_id").eq("id", classId).maybeSingle();
    if (!cls) return fail("Class not found.");
    const { data: allowed } = await supabase.rpc("can_manage_course", { p_course: cls.course_id });
    if (!allowed) return fail("You can only take attendance for your own courses.");
    const rows = entries.map((e) => ({
      student_id: e.studentId,
      class_id: classId,
      course_id: cls.course_id,
      status: e.status,
      recorded_by: user.id,
    }));
    const { error } = await supabase.from("attendance").upsert(rows, { onConflict: "student_id,class_id" });
    if (error) throw error;
    for (const role of ["student", "teacher", "admin"]) {
      revalidatePath(`/${role}/attendance`, "layout");
      revalidatePath(`/${role}/dashboard`);
    }
    const present = entries.filter((e) => e.status === "present" || e.status === "late").length;
    return ok(`Attendance saved — ${present} of ${entries.length} present.`);
  } catch (error) {
    return toActionError(error);
  }
}
