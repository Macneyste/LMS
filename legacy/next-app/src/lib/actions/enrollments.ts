"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authorize } from "@/lib/auth";
import { fail, ok, parseForm, toActionError } from "@/lib/actions/helpers";
import type { ActionState, EnrollmentStatus } from "@/lib/types";

function revalidateEnrollments() {
  revalidatePath("/admin/enrollments");
  revalidatePath("/admin/students", "layout");
  revalidatePath("/admin/courses", "layout");
  revalidatePath("/admin/dashboard");
  revalidatePath("/student", "layout");
  revalidatePath("/teacher", "layout");
}

const schema = z.object({
  studentId: z.uuid("Choose a student."),
  courseIds: z.union([z.array(z.uuid()), z.uuid()], { message: "Choose at least one course." }),
});

export async function enrollStudent(_prev: ActionState | null, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(schema, formData);
  if (parsed.error) return parsed.error;
  const courseIds = Array.isArray(parsed.data.courseIds) ? parsed.data.courseIds : [parsed.data.courseIds];
  try {
    const { supabase } = await authorize(["admin"]);
    const { data: existing } = await supabase.from("enrollments").select("course_id, status").eq("student_id", parsed.data.studentId).in("course_id", courseIds);
    const known = new Map((existing ?? []).map((e) => [e.course_id as string, e.status as EnrollmentStatus]));
    const fresh = courseIds.filter((id) => !known.has(id));
    const revived = courseIds.filter((id) => known.get(id) === "dropped");
    if (fresh.length) {
      const { error } = await supabase.from("enrollments").insert(fresh.map((course_id) => ({ student_id: parsed.data.studentId, course_id, status: "active" })));
      if (error) throw error;
    }
    if (revived.length) {
      const { error } = await supabase
        .from("enrollments")
        .update({ status: "active", completed_at: null })
        .eq("student_id", parsed.data.studentId)
        .in("course_id", revived);
      if (error) throw error;
    }
    revalidateEnrollments();
    const added = fresh.length + revived.length;
    return added ? ok(`Enrolled in ${added} course${added === 1 ? "" : "s"}.`) : fail("The student is already enrolled in the selected course(s).");
  } catch (error) {
    return toActionError(error);
  }
}

export async function setEnrollmentStatus(id: string, status: EnrollmentStatus): Promise<ActionState> {
  if (!z.uuid().safeParse(id).success || !["active", "completed", "dropped"].includes(status)) return fail("Invalid request.");
  try {
    const { supabase } = await authorize(["admin"]);
    const { data, error } = await supabase
      .from("enrollments")
      .update({ status, completed_at: status === "completed" ? new Date().toISOString() : null })
      .eq("id", id)
      .select("id");
    if (error) throw error;
    if (!data?.length) return fail("Enrollment not found.");
    revalidateEnrollments();
    return ok(status === "dropped" ? "Enrollment dropped." : status === "completed" ? "Marked as completed." : "Enrollment reactivated.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function deleteEnrollment(id: string): Promise<ActionState> {
  if (!z.uuid().safeParse(id).success) return fail("Invalid enrollment.");
  try {
    const { supabase } = await authorize(["admin"]);
    const { data, error } = await supabase.from("enrollments").delete().eq("id", id).select("id");
    if (error) throw error;
    if (!data?.length) return fail("Enrollment not found.");
    revalidateEnrollments();
    return ok("Enrollment removed.");
  } catch (error) {
    return toActionError(error);
  }
}
