"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { SITE_URL } from "@/lib/env";
import { dashboardPath } from "@/lib/auth";
import { fail, ok, parseForm } from "@/lib/actions/helpers";
import type { ActionState, Role } from "@/lib/types";
import { safeRedirectPath } from "@/lib/utils";

const signInSchema = z.object({
  email: z.email("Enter a valid email address.").trim().toLowerCase(),
  password: z.string().min(1, "Enter your password."),
  next: z.string().optional(),
});

export async function signIn(_prev: ActionState | null, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(signInSchema, formData);
  if (parsed.error) return parsed.error;
  const { email, password, next } = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) {
    return fail("Incorrect email or password.");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, status")
    .eq("id", data.user.id)
    .maybeSingle();

  if (!profile) {
    await supabase.auth.signOut();
    return fail("Your account has no profile yet. Please contact an administrator.");
  }
  if (profile.status !== "active") {
    await supabase.auth.signOut();
    return fail("Your account has been deactivated. Please contact an administrator.");
  }

  const role = profile.role as Role;
  const target = safeRedirectPath(next, "");
  redirect(target.startsWith(`/${role}/`) ? target : dashboardPath(role));
}

const emailSchema = z.object({ email: z.email("Enter a valid email address.").trim().toLowerCase() });

export async function requestPasswordReset(_prev: ActionState | null, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(emailSchema, formData);
  if (parsed.error) return parsed.error;

  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${SITE_URL}/auth/callback?next=/reset-password`,
  });

  // Always the same answer, so the form cannot be used to discover accounts.
  return ok("If an account exists for that email, a reset link is on its way.");
}

const passwordSchema = z
  .object({
    password: z
      .string()
      .min(8, "Use at least 8 characters.")
      .max(72, "Use 72 characters or fewer.")
      .regex(/[A-Za-z]/, "Include at least one letter.")
      .regex(/[0-9]/, "Include at least one number."),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords do not match." });

export async function resetPassword(_prev: ActionState | null, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(passwordSchema, formData);
  if (parsed.error) return parsed.error;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail("Your reset link has expired. Please request a new one.");

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return fail(error.message);

  redirect("/?reset=1");
}
