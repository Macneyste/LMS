"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authorize } from "@/lib/auth";
import { fail, ok, parseForm, toActionError, zText } from "@/lib/actions/helpers";
import { SITE_URL } from "@/lib/env";
import type { ActionState, NotificationPreferences, PrivacyPreferences } from "@/lib/types";

const profileSchema = z.object({
  fullName: zText(120, 2),
  avatarRef: z.string().trim().max(1000).optional().default(""),
  removeAvatar: z.string().optional(),
});

export async function updateProfile(_prev: ActionState | null, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(profileSchema, formData);
  if (parsed.error) return parsed.error;
  const { fullName, avatarRef, removeAvatar } = parsed.data;
  try {
    const { user, supabase } = await authorize();
    const update: { full_name: string; avatar_url?: string | null } = { full_name: fullName };
    if (removeAvatar === "1") update.avatar_url = null;
    else if (avatarRef) {
      if (!avatarRef.startsWith(`avatars/${user.id}/`)) return fail("Invalid avatar upload.");
      const path = avatarRef.slice("avatars/".length);
      update.avatar_url = supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
    }
    const { error } = await supabase.from("profiles").update(update).eq("id", user.id);
    if (error) throw error;
    revalidatePath("/", "layout");
    return ok("Profile updated.");
  } catch (error) {
    return toActionError(error);
  }
}

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password."),
    password: z
      .string()
      .min(8, "Use at least 8 characters.")
      .max(72)
      .regex(/[A-Za-z]/, "Include at least one letter.")
      .regex(/\d/, "Include at least one number."),
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, { path: ["confirmPassword"], message: "Passwords do not match." })
  .refine((v) => v.password !== v.currentPassword, { path: ["password"], message: "Choose a password you haven't used here." });

export async function changePassword(_prev: ActionState | null, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(passwordSchema, formData);
  if (parsed.error) return parsed.error;
  try {
    const { user, supabase } = await authorize();
    const { error: verifyError } = await supabase.auth.signInWithPassword({ email: user.email, password: parsed.data.currentPassword });
    if (verifyError) return fail("Your current password is incorrect.", { fieldErrors: { currentPassword: ["Incorrect password."] } });
    const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
    if (error) throw error;
    return ok("Password changed.");
  } catch (error) {
    return toActionError(error);
  }
}

function isTimeZone(value: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export async function updateTimezone(_prev: ActionState | null, formData: FormData): Promise<ActionState> {
  const timezone = String(formData.get("timezone") ?? "").trim();
  if (!timezone || timezone.length > 64 || !isTimeZone(timezone)) {
    return fail("Choose a valid timezone.", { fieldErrors: { timezone: ["Choose a valid timezone."] } });
  }
  try {
    const { user, supabase } = await authorize();
    const { error } = await supabase.from("user_settings").update({ timezone }).eq("user_id", user.id);
    if (error) throw error;
    revalidatePath("/", "layout");
    return ok("Timezone saved. Dates now show in " + timezone.replace(/_/g, " ") + ".");
  } catch (error) {
    return toActionError(error);
  }
}

const notificationKeys: (keyof NotificationPreferences)[] = [
  "announcements",
  "assignments",
  "grades",
  "messages",
  "live_classes",
  "achievements",
  "email_digest",
];
const privacyKeys: (keyof PrivacyPreferences)[] = ["show_profile_to_classmates", "show_online_status", "share_progress_with_teachers"];

export async function updateNotificationPreferences(_prev: ActionState | null, formData: FormData): Promise<ActionState> {
  const prefs = Object.fromEntries(notificationKeys.map((k) => [k, formData.get(k) === "on"])) as unknown as NotificationPreferences;
  try {
    const { user, supabase } = await authorize();
    const { error } = await supabase.from("user_settings").update({ notification_preferences: prefs }).eq("user_id", user.id);
    if (error) throw error;
    revalidatePath(`/${user.profile.role}/settings`, "layout");
    return ok("Notification preferences saved.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function updatePrivacyPreferences(_prev: ActionState | null, formData: FormData): Promise<ActionState> {
  const prefs = Object.fromEntries(privacyKeys.map((k) => [k, formData.get(k) === "on"])) as unknown as PrivacyPreferences;
  try {
    const { user, supabase } = await authorize();
    const { error } = await supabase.from("user_settings").update({ privacy_preferences: prefs }).eq("user_id", user.id);
    if (error) throw error;
    revalidatePath(`/${user.profile.role}/settings`, "layout");
    return ok("Privacy settings saved.");
  } catch (error) {
    return toActionError(error);
  }
}

/** Sends a password-reset email to the signed-in user (alternative to changing it here). */
export async function sendPasswordResetEmail(): Promise<ActionState> {
  try {
    const { user, supabase } = await authorize();
    const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
      redirectTo: `${SITE_URL}/auth/callback?next=/reset-password`,
    });
    if (error) throw error;
    return ok(`We sent a reset link to ${user.email}.`);
  } catch (error) {
    return toActionError(error);
  }
}
