"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useOptimistic, useRef, useState, startTransition } from "react";
import { Check, CheckCheck, Paperclip, SendHorizontal, X } from "lucide-react";
import { markConversationRead, sendMessage } from "@/lib/actions/messages";
import { createClient } from "@/lib/supabase/client";
import { Spinner } from "@/components/ui/spinner";
import type { Message } from "@/lib/types";
import { cn, fileHref } from "@/lib/utils";

type Pending = Message & { pending?: boolean };

function dayLabel(value: string, timeZone: string) {
  const fmt = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  const key = fmt(new Date(value));
  const today = fmt(new Date());
  const yesterday = fmt(new Date(Date.now() - 86_400_000));
  if (key === today) return "Today";
  if (key === yesterday) return "Yesterday";
  return new Intl.DateTimeFormat("en-GB", { timeZone, day: "2-digit", month: "short", year: "numeric" }).format(new Date(value));
}

const timeOf = (value: string, timeZone: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone, hour: "2-digit", minute: "2-digit" }).format(new Date(value));

export function ChatThread({
  messages,
  userId,
  otherId,
  timeZone,
  canSend,
}: {
  messages: Message[];
  userId: string;
  otherId: string;
  timeZone: string;
  canSend: boolean;
}) {
  const router = useRouter();
  const [state, action, sending] = useActionState(sendMessage, null);
  const [optimistic, addOptimistic] = useOptimistic<Pending[], Pending>(messages, (list, item) => [...list, item]);
  const [text, setText] = useState("");
  const [attachment, setAttachment] = useState<{ ref: string; name: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const unreadFromOther = messages.some((m) => m.sender_id === otherId && !m.is_read);
  useEffect(() => {
    if (unreadFromOther) void markConversationRead(otherId).then(() => router.refresh());
  }, [unreadFromOther, otherId, router]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [optimistic.length]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`chat:${userId}:${otherId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `receiver_id=eq.${userId}` }, () => router.refresh())
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages", filter: `sender_id=eq.${userId}` }, () => router.refresh())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, otherId, router]);

  const upload = async (file: File) => {
    setUploadError(null);
    if (file.size > 25 * 1024 * 1024) return setUploadError("Attachments are limited to 25 MB.");
    setUploading(true);
    const path = `${userId}/${otherId}/${Date.now()}-${file.name.replace(/[^\w.\-]+/g, "_").slice(-80)}`;
    const { error } = await createClient().storage.from("message-attachments").upload(path, file, { contentType: file.type || undefined });
    setUploading(false);
    if (error) return setUploadError(error.message);
    setAttachment({ ref: `message-attachments/${path}`, name: file.name });
  };

  const submit = (formData: FormData) => {
    const body = String(formData.get("message") ?? "").trim();
    if (!body && !attachment) return;
    startTransition(() => {
      addOptimistic({
        id: `pending-${Date.now()}`,
        sender_id: userId,
        receiver_id: otherId,
        message: body,
        attachment_url: attachment?.ref ?? null,
        is_read: false,
        created_at: new Date().toISOString(),
        pending: true,
      });
      action(formData);
    });
    setText("");
    setAttachment(null);
  };

  let lastDay = "";
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-4 py-5 sm:px-6">
        {optimistic.length === 0 ? <p className="py-10 text-center text-sm text-muted">Say hello 👋</p> : null}
        {optimistic.map((m) => {
          const mine = m.sender_id === userId;
          const day = dayLabel(m.created_at, timeZone);
          const showDay = day !== lastDay;
          lastDay = day;
          return (
            <div key={m.id}>
              {showDay ? (
                <div className="my-4 flex justify-center">
                  <span className="rounded-full bg-background px-3 py-1 text-[11px] font-medium text-muted">{day}</span>
                </div>
              ) : null}
              <div className={cn("flex", mine ? "justify-end" : "justify-start")}>
                <div
                  className={cn(
                    "max-w-[80%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed sm:max-w-[65%]",
                    mine ? "rounded-br-md bg-primary text-white" : "rounded-bl-md bg-background text-ink",
                    m.pending && "opacity-70",
                  )}
                >
                  {m.message ? <p className="whitespace-pre-wrap break-words">{m.message}</p> : null}
                  {m.attachment_url ? (
                    <a
                      href={fileHref(m.attachment_url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={cn(
                        "mt-1 flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium underline-offset-2 hover:underline",
                        mine ? "bg-white/15" : "bg-card",
                      )}
                    >
                      <Paperclip className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{m.attachment_url.split("/").pop()?.replace(/^\d+-/, "")}</span>
                    </a>
                  ) : null}
                  <p className={cn("mt-1 flex items-center justify-end gap-1 text-[10px]", mine ? "text-white/70" : "text-muted")}>
                    {timeOf(m.created_at, timeZone)}
                    {mine ? m.pending ? <Spinner className="h-2.5 w-2.5" /> : m.is_read ? <CheckCheck className="h-3 w-3" /> : <Check className="h-3 w-3" /> : null}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
        <div ref={bottom} />
      </div>

      {canSend ? (
        <form action={submit} className="border-t border-line bg-card p-3 pb-safe sm:p-4">
          <input type="hidden" name="receiverId" value={otherId} />
          <input type="hidden" name="attachmentRef" value={attachment?.ref ?? ""} />
          {state && !state.ok && !sending ? <p className="mb-2 text-xs font-medium text-danger">{state.message}</p> : null}
          {uploadError ? <p className="mb-2 text-xs font-medium text-danger">{uploadError}</p> : null}
          {attachment ? (
            <div className="mb-2 inline-flex max-w-full items-center gap-2 rounded-lg bg-primary-50 px-2.5 py-1.5 text-xs text-ink">
              <Paperclip className="h-3.5 w-3.5 text-primary" />
              <span className="truncate">{attachment.name}</span>
              <button type="button" aria-label="Remove attachment" onClick={() => setAttachment(null)} className="text-muted hover:text-danger">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}
          <div className="flex items-end gap-2">
            <input
              ref={fileInput}
              type="file"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void upload(file);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              disabled={uploading}
              aria-label="Attach a file"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-primary-50 hover:text-primary disabled:opacity-60"
            >
              {uploading ? <Spinner className="h-4 w-4" /> : <Paperclip className="h-5 w-5" />}
            </button>
            <textarea
              name="message"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
              rows={1}
              maxLength={4000}
              placeholder="Type a message…"
              aria-label="Message"
              className="max-h-32 min-h-11 flex-1 resize-none rounded-xl border border-line bg-background px-3.5 py-2.5 text-sm text-ink outline-none placeholder:text-muted-light focus:border-primary focus:bg-card"
            />
            <button
              type="submit"
              disabled={uploading || (!text.trim() && !attachment)}
              aria-label="Send message"
              className="bg-brand-gradient flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white shadow-fab disabled:opacity-50"
            >
              <SendHorizontal className="h-5 w-5" />
            </button>
          </div>
        </form>
      ) : (
        <p className="border-t border-line bg-card p-4 text-center text-xs text-muted">You can&apos;t reply to this conversation.</p>
      )}
    </div>
  );
}
