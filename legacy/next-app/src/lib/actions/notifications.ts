"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authorize } from "@/lib/auth";
import { fail, ok, toActionError } from "@/lib/actions/helpers";
import type { ActionState } from "@/lib/types";

export async function markNotificationRead(id: string): Promise<ActionState> {
  if (!z.uuid().safeParse(id).success) return fail("Invalid notification.");
  try {
    const { user, supabase } = await authorize();
    const { error } = await supabase.from("notifications").update({ is_read: true }).eq("id", id).eq("user_id", user.id);
    if (error) throw error;
    revalidatePath(`/${user.profile.role}`, "layout");
    return ok();
  } catch (error) {
    return toActionError(error);
  }
}

export async function markAllNotificationsRead(): Promise<ActionState> {
  try {
    const { user, supabase } = await authorize();
    const { error } = await supabase.from("notifications").update({ is_read: true }).eq("user_id", user.id).eq("is_read", false);
    if (error) throw error;
    revalidatePath(`/${user.profile.role}`, "layout");
    return ok("All caught up!");
  } catch (error) {
    return toActionError(error);
  }
}

export async function deleteNotification(id: string): Promise<ActionState> {
  if (!z.uuid().safeParse(id).success) return fail("Invalid notification.");
  try {
    const { user, supabase } = await authorize();
    const { error } = await supabase.from("notifications").delete().eq("id", id).eq("user_id", user.id);
    if (error) throw error;
    revalidatePath(`/${user.profile.role}`, "layout");
    return ok();
  } catch (error) {
    return toActionError(error);
  }
}

export async function clearReadNotifications(): Promise<ActionState> {
  try {
    const { user, supabase } = await authorize();
    const { error } = await supabase.from("notifications").delete().eq("user_id", user.id).eq("is_read", true);
    if (error) throw error;
    revalidatePath(`/${user.profile.role}`, "layout");
    return ok("Read notifications cleared.");
  } catch (error) {
    return toActionError(error);
  }
}
