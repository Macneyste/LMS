"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { authorize } from "@/lib/auth";
import { fail, ok, parseForm, toActionError, zOptionalText, zOptionalUuid, zText } from "@/lib/actions/helpers";
import type { ActionState, CourseStatus } from "@/lib/types";

function revalidateCourses(id?: string) {
  for (const role of ["student", "teacher", "admin"]) {
    revalidatePath(`/${role}/courses`, "layout");
    revalidatePath(`/${role}/dashboard`);
  }
  if (id) revalidatePath(`/admin/courses/${id}`, "layout");
}

const courseSchema = z.object({
  id: zOptionalUuid,
  title: zText(160, 2),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(1, "Enter a course code.")
    .max(12, "Codes are at most 12 characters.")
    .regex(/^[A-Z0-9-]+$/, "Use letters, numbers and dashes."),
  description: zOptionalText(5000),
  color: z.enum(["purple", "blue", "orange", "green", "red"]),
  icon: z.string().trim().max(32).default("book"),
  status: z.enum(["draft", "active", "archived"]),
  teacherIds: z.union([z.array(z.uuid()), z.uuid()]).optional(),
});

export async function saveCourse(_prev: ActionState | null, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(courseSchema, formData);
  if (parsed.error) return parsed.error;
  const { id, teacherIds, ...rest } = parsed.data;
  let courseId = id;
  try {
    const { user, supabase } = await authorize(["admin"]);
    const row = { title: rest.title, code: rest.code, description: rest.description, color: rest.color, icon: rest.icon || "book", status: rest.status };
    if (id) {
      const { error } = await supabase.from("courses").update(row).eq("id", id);
      if (error) throw error;
    } else {
      const { data, error } = await supabase.from("courses").insert({ ...row, created_by: user.id }).select("id").single();
      if (error) throw error;
      courseId = data.id as string;
      const teachers = teacherIds ? (Array.isArray(teacherIds) ? teacherIds : [teacherIds]) : [];
      if (teachers.length) {
        const { error: tError } = await supabase.from("course_teachers").insert(teachers.map((teacher_id) => ({ course_id: courseId, teacher_id })));
        if (tError) throw tError;
      }
    }
    revalidateCourses(courseId ?? undefined);
  } catch (error) {
    return toActionError(error);
  }
  redirect(`/admin/courses/${courseId}`);
}

export async function setCourseStatus(id: string, status: CourseStatus): Promise<ActionState> {
  if (!z.uuid().safeParse(id).success || !["draft", "active", "archived"].includes(status)) return fail("Invalid request.");
  try {
    const { supabase } = await authorize(["admin"]);
    const { error } = await supabase.from("courses").update({ status }).eq("id", id);
    if (error) throw error;
    revalidateCourses(id);
    return ok(status === "archived" ? "Course archived." : status === "active" ? "Course published." : "Course moved to draft.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function deleteCourse(id: string): Promise<ActionState> {
  if (!z.uuid().safeParse(id).success) return fail("Invalid course.");
  try {
    const { supabase } = await authorize(["admin"]);
    const { data, error } = await supabase.from("courses").delete().eq("id", id).select("id");
    if (error) throw error;
    if (!data?.length) return fail("Course not found.");
    revalidateCourses();
  } catch (error) {
    return toActionError(error);
  }
  redirect("/admin/courses");
}

export async function assignTeacher(courseId: string, teacherId: string): Promise<ActionState> {
  if (!z.uuid().safeParse(courseId).success || !z.uuid().safeParse(teacherId).success) return fail("Choose a teacher.");
  try {
    const { supabase } = await authorize(["admin"]);
    const { error } = await supabase.from("course_teachers").insert({ course_id: courseId, teacher_id: teacherId });
    if (error) throw error;
    revalidateCourses(courseId);
    revalidatePath("/admin/teachers", "layout");
    return ok("Teacher assigned.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function unassignTeacher(courseId: string, teacherId: string): Promise<ActionState> {
  if (!z.uuid().safeParse(courseId).success || !z.uuid().safeParse(teacherId).success) return fail("Invalid request.");
  try {
    const { supabase } = await authorize(["admin"]);
    const { error } = await supabase.from("course_teachers").delete().eq("course_id", courseId).eq("teacher_id", teacherId);
    if (error) throw error;
    revalidateCourses(courseId);
    revalidatePath("/admin/teachers", "layout");
    return ok("Teacher removed from the course.");
  } catch (error) {
    return toActionError(error);
  }
}

const appSchema = z.object({
  institutionName: zText(120, 2),
  academicTerm: zText(60, 1),
  supportEmail: z.union([z.email("Enter a valid email address."), z.literal("")]).optional().default(""),
  defaultTimezone: z.string().trim().min(1).max(64),
  allowStudentMessaging: z.string().optional(),
});

export async function updateAppSettings(_prev: ActionState | null, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(appSchema, formData);
  if (parsed.error) return parsed.error;
  const v = parsed.data;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: v.defaultTimezone });
  } catch {
    return fail("Choose a valid timezone.", { fieldErrors: { defaultTimezone: ["Invalid timezone."] } });
  }
  try {
    const { supabase } = await authorize(["admin"]);
    const { error } = await supabase
      .from("app_settings")
      .update({
        institution_name: v.institutionName,
        academic_term: v.academicTerm,
        support_email: v.supportEmail || null,
        default_timezone: v.defaultTimezone,
        allow_student_messaging: v.allowStudentMessaging === "on",
      })
      .eq("id", true);
    if (error) throw error;
    revalidatePath("/", "layout");
    return ok("Platform settings saved.");
  } catch (error) {
    return toActionError(error);
  }
}
