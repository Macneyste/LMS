"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authorize } from "@/lib/auth";
import { fail, ok, parseForm, toActionError } from "@/lib/actions/helpers";
import type { ActionState } from "@/lib/types";

const schema = z.object({
  receiverId: z.uuid(),
  message: z.string().trim().max(4000, "Messages are limited to 4,000 characters.").optional().default(""),
  attachmentRef: z.string().trim().max(1000).optional().default(""),
});

export async function sendMessage(_prev: ActionState | null, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(schema, formData);
  if (parsed.error) return parsed.error;
  const { receiverId, message, attachmentRef } = parsed.data;
  if (!message && !attachmentRef) return fail("Write a message or attach a file.");
  try {
    const { user, supabase } = await authorize();
    if (attachmentRef && !attachmentRef.startsWith(`message-attachments/${user.id}/${receiverId}/`)) {
      return fail("Invalid attachment.");
    }
    const { error } = await supabase.from("messages").insert({
      sender_id: user.id,
      receiver_id: receiverId,
      message,
      attachment_url: attachmentRef || null,
    });
    if (error) throw error;
    revalidatePath(`/${user.profile.role}/messages`, "layout");
    return ok();
  } catch (error) {
    return toActionError(error);
  }
}

export async function markConversationRead(otherId: string): Promise<ActionState> {
  if (!z.uuid().safeParse(otherId).success) return fail("Invalid conversation.");
  try {
    const { user, supabase } = await authorize();
    const { error } = await supabase
      .from("messages")
      .update({ is_read: true })
      .eq("receiver_id", user.id)
      .eq("sender_id", otherId)
      .eq("is_read", false);
    if (error) throw error;
    return ok();
  } catch (error) {
    return toActionError(error);
  }
}
