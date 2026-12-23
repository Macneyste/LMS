"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { authorize } from "@/lib/auth";
import { fail, ok, parseForm, toActionError, zText } from "@/lib/actions/helpers";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ActionState, Role } from "@/lib/types";

const roles = ["student", "teacher", "admin"] as const;
const password = z
  .string()
  .min(8, "Use at least 8 characters.")
  .max(72)
  .regex(/[A-Za-z]/, "Include at least one letter.")
  .regex(/\d/, "Include at least one number.");

const listPath = (role: Role) => (role === "teacher" ? "/admin/teachers" : role === "admin" ? "/admin/settings" : "/admin/students");
const detailPath = (role: Role, id: string) => (role === "admin" ? "/admin/settings" : `${listPath(role)}/${id}`);

function revalidateUsers() {
  revalidatePath("/admin/students", "layout");
  revalidatePath("/admin/teachers", "layout");
  revalidatePath("/admin/dashboard");
  revalidatePath("/admin/enrollments");
  revalidatePath("/admin/courses", "layout");
}

const createSchema = z.object({
  role: z.enum(roles),
  fullName: zText(120, 2),
  email: z.email("Enter a valid email address.").trim().toLowerCase(),
  password,
  courseIds: z.union([z.array(z.uuid()), z.uuid()]).optional(),
});

export async function createUser(_prev: ActionState | null, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(createSchema, formData);
  if (parsed.error) return parsed.error;
  const { role, fullName, email, courseIds } = parsed.data;
  const courses = courseIds ? (Array.isArray(courseIds) ? courseIds : [courseIds]) : [];
  let id: string;
  try {
    const { supabase } = await authorize(["admin"]);
    const admin = createAdminClient();
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password: parsed.data.password,
      email_confirm: true,
      app_metadata: { role },
      user_metadata: { full_name: fullName },
    });
    if (error) {
      if (/already|registered|exists/i.test(error.message)) return fail("An account with this email already exists.", { fieldErrors: { email: ["Email already in use."] } });
      throw error;
    }
    id = data.user.id;
    if (courses.length && role !== "admin") {
      const { error: linkError } =
        role === "student"
          ? await supabase.from("enrollments").insert(courses.map((course_id) => ({ student_id: id, course_id, status: "active" })))
          : await supabase.from("course_teachers").insert(courses.map((course_id) => ({ teacher_id: id, course_id })));
      if (linkError) throw linkError;
    }
    revalidateUsers();
  } catch (error) {
    return toActionError(error);
  }
  redirect(detailPath(role, id));
}

const updateSchema = z.object({
  id: z.uuid(),
  fullName: zText(120, 2),
  email: z.email("Enter a valid email address.").trim().toLowerCase(),
});

export async function updateUser(_prev: ActionState | null, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(updateSchema, formData);
  if (parsed.error) return parsed.error;
  const { id, fullName, email } = parsed.data;
  try {
    const { supabase } = await authorize(["admin"]);
    const { data: current } = await supabase.from("profiles").select("email").eq("id", id).maybeSingle();
    if (!current) return fail("User not found.");
    const admin = createAdminClient();
    const { error } = await admin.auth.admin.updateUserById(id, {
      ...(current.email !== email ? { email, email_confirm: true } : {}),
      user_metadata: { full_name: fullName },
    });
    if (error) {
      if (/already|registered|exists/i.test(error.message)) return fail("Another account already uses this email.", { fieldErrors: { email: ["Email already in use."] } });
      throw error;
    }
    const { error: profileError } = await supabase.from("profiles").update({ full_name: fullName }).eq("id", id);
    if (profileError) throw profileError;
    revalidateUsers();
    return ok("Account details saved.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function setUserStatus(id: string, active: boolean): Promise<ActionState> {
  if (!z.uuid().safeParse(id).success) return fail("Invalid user.");
  try {
    const { user, supabase } = await authorize(["admin"]);
    if (id === user.id) return fail("You cannot deactivate your own account.");
    const admin = createAdminClient();
    const { error: banError } = await admin.auth.admin.updateUserById(id, { ban_duration: active ? "none" : "876000h" });
    if (banError) throw banError;
    const { error } = await supabase.from("profiles").update({ status: active ? "active" : "inactive" }).eq("id", id);
    if (error) throw error;
    revalidateUsers();
    return ok(active ? "Account reactivated." : "Account deactivated — the user can no longer sign in.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function changeUserRole(id: string, role: Role): Promise<ActionState> {
  if (!z.uuid().safeParse(id).success || !roles.includes(role)) return fail("Invalid request.");
  let destination = "";
  try {
    const { user, supabase } = await authorize(["admin"]);
    if (id === user.id) return fail("You cannot change your own role.");
    const { data: profile } = await supabase.from("profiles").select("role").eq("id", id).maybeSingle();
    if (!profile) return fail("User not found.");
    if (profile.role === role) return ok("Role unchanged.");
    if (profile.role === "student") {
      const { count } = await supabase.from("enrollments").select("id", { count: "exact", head: true }).eq("student_id", id);
      if (count) return fail(`Remove this student's ${count} enrollment${count === 1 ? "" : "s"} before changing their role.`);
    }
    if (profile.role === "teacher") {
      const { count } = await supabase.from("course_teachers").select("id", { count: "exact", head: true }).eq("teacher_id", id);
      if (count) return fail(`Unassign this teacher from ${count} course${count === 1 ? "" : "s"} before changing their role.`);
    }
    const admin = createAdminClient();
    const { error: metaError } = await admin.auth.admin.updateUserById(id, { app_metadata: { role } });
    if (metaError) throw metaError;
    const { error } = await supabase.from("profiles").update({ role }).eq("id", id);
    if (error) throw error;
    revalidateUsers();
    destination = detailPath(role, id);
  } catch (error) {
    return toActionError(error);
  }
  redirect(destination);
}

const resetSchema = z.object({ id: z.uuid(), password });

export async function setUserPassword(_prev: ActionState | null, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(resetSchema, formData);
  if (parsed.error) return parsed.error;
  try {
    await authorize(["admin"]);
    const { error } = await createAdminClient().auth.admin.updateUserById(parsed.data.id, { password: parsed.data.password });
    if (error) throw error;
    return ok("Password updated. Share it with the user securely.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function deleteUser(id: string): Promise<ActionState> {
  if (!z.uuid().safeParse(id).success) return fail("Invalid user.");
  let role: Role = "student";
  try {
    const { user, supabase } = await authorize(["admin"]);
    if (id === user.id) return fail("You cannot delete your own account.");
    const { data: profile } = await supabase.from("profiles").select("role").eq("id", id).maybeSingle();
    if (!profile) return fail("User not found.");
    role = profile.role as Role;
    const { error } = await createAdminClient().auth.admin.deleteUser(id);
    if (error) throw error;
    revalidateUsers();
  } catch (error) {
    return toActionError(error);
  }
  redirect(listPath(role));
}
