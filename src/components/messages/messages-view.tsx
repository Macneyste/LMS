import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { MessageSquareText, Plus } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import type { SessionUser } from "@/lib/auth";
import { canMessage, getContact, getContacts, getConversations, getThread } from "@/lib/data/messages";
import { cn, roleLabel } from "@/lib/utils";
import { ChatThread } from "./chat-thread";
import { ContactPicker } from "./contact-picker";
import { ConversationList } from "./conversation-list";

/**
 * Two-pane messenger. On phones only one pane is visible: the list at
 * /messages, the thread at /messages/[userId].
 */
export async function MessagesView({
  supabase,
  user,
  activeId,
}: {
  supabase: SupabaseClient;
  user: SessionUser;
  activeId?: string | "new";
}) {
  const role = user.profile.role;
  const basePath = `/${role}/messages`;
  const conversations = await getConversations(supabase, user.id);
  const selected = activeId && activeId !== "new" ? activeId : undefined;

  let pane: React.ReactNode = (
    <div className="hidden h-full flex-col items-center justify-center p-10 text-center md:flex">
      <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-light text-primary">
        <MessageSquareText className="h-7 w-7" />
      </span>
      <p className="mt-4 text-base font-semibold text-ink">Your messages</p>
      <p className="mt-1 max-w-xs text-sm text-muted">Select a conversation or start a new one.</p>
    </div>
  );

  if (activeId === "new") {
    const contacts = await getContacts(supabase, user.id, role);
    pane = <ContactPicker contacts={contacts} basePath={basePath} />;
  } else if (selected) {
    const [contact, thread, allowed] = await Promise.all([
      getContact(supabase, selected),
      getThread(supabase, user.id, selected),
      canMessage(supabase, selected),
    ]);
    pane = contact ? (
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex items-center gap-3 border-b border-line px-4 py-3 sm:px-6">
          <Avatar name={contact.full_name} src={contact.avatar_url} size={40} />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-ink">{contact.full_name}</p>
            <p className="text-xs text-muted">{roleLabel(contact.role)}</p>
          </div>
        </div>
        <ChatThread messages={thread} userId={user.id} otherId={selected} timeZone={user.timeZone} canSend={allowed} />
      </div>
    ) : (
      <p className="p-10 text-center text-sm text-muted">This conversation is not available.</p>
    );
  }

  return (
    <div className="-mx-5 flex h-[calc(100dvh-12.5rem)] min-h-[420px] overflow-hidden border-y border-line bg-card sm:-mx-6 md:mx-0 md:h-[calc(100dvh-10.75rem)] md:rounded-card md:border md:shadow-card">
      <aside className={cn("w-full shrink-0 flex-col border-line md:flex md:w-[320px] md:border-r", activeId ? "hidden" : "flex")}>
        <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
          <p className="text-[15px] font-semibold text-ink">Chats</p>
          <Link
            href={`${basePath}/new`}
            aria-label="New conversation"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-light text-primary hover:bg-[#e6e2ff]"
          >
            <Plus className="h-5 w-5" />
          </Link>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <ConversationList conversations={conversations} basePath={basePath} activeId={selected} userId={user.id} timeZone={user.timeZone} />
        </div>
      </aside>
      <section className={cn("min-w-0 flex-1 flex-col md:flex", activeId ? "flex" : "hidden")}>{pane}</section>
    </div>
  );
}
