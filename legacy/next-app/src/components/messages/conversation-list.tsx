import Link from "next/link";
import { Paperclip } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import type { Conversation } from "@/lib/data/messages";
import { formatInZone, todayKey, dateKey } from "@/lib/dates";
import { cn, roleLabel } from "@/lib/utils";

function stamp(value: string, timeZone: string) {
  return dateKey(value, timeZone) === todayKey(timeZone) ? formatInZone(value, "hh:mm a", timeZone) : formatInZone(value, "dd MMM", timeZone);
}

export function ConversationList({
  conversations,
  basePath,
  activeId,
  userId,
  timeZone,
}: {
  conversations: Conversation[];
  basePath: string;
  activeId?: string;
  userId: string;
  timeZone: string;
}) {
  if (!conversations.length) {
    return <p className="px-4 py-10 text-center text-sm text-muted">No conversations yet. Start one with the + button.</p>;
  }
  return (
    <ul className="divide-y divide-line/70">
      {conversations.map(({ other, last, unread }) => {
        const mine = last.sender_id === userId;
        return (
          <li key={other.id}>
            <Link
              href={`${basePath}/${other.id}`}
              scroll={false}
              aria-current={activeId === other.id ? "page" : undefined}
              className={cn("flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-primary-50/60", activeId === other.id && "bg-primary-50")}
            >
              <Avatar name={other.full_name} src={other.avatar_url} size={44} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className={cn("truncate text-sm text-ink", unread ? "font-bold" : "font-semibold")}>{other.full_name}</p>
                  <span className="shrink-0 text-[11px] text-muted">{stamp(last.created_at, timeZone)}</span>
                </div>
                <div className="mt-0.5 flex items-center justify-between gap-2">
                  <p className={cn("flex min-w-0 items-center gap-1 truncate text-xs", unread ? "font-medium text-ink-soft" : "text-muted")}>
                    {mine ? <span className="shrink-0">You:</span> : null}
                    {last.attachment_url && !last.message ? (
                      <>
                        <Paperclip className="h-3 w-3 shrink-0" /> Attachment
                      </>
                    ) : (
                      <span className="truncate">{last.message}</span>
                    )}
                  </p>
                  {unread ? (
                    <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-bold text-white">{unread}</span>
                  ) : (
                    <span className="shrink-0 text-[10px] font-medium text-muted-light">{roleLabel(other.role)}</span>
                  )}
                </div>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
