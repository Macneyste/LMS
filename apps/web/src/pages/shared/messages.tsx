import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, CheckCheck, Paperclip, Plus, Search, SendHorizontal, Users, X } from "lucide-react";
import { UPLOAD_RULES } from "@learnova/constants";
import type { ConversationSummary, Message } from "@learnova/shared-types";
import { PageHeader } from "@/components/layout/page-header";
import { useShell } from "@/components/layout/shell-context";
import { Avatar } from "@/components/ui/avatar";
import { Input } from "@/components/ui/form";
import { PageLoader } from "@/components/ui/query-state";
import { Spinner } from "@/components/ui/spinner";
import { api, errorMessage } from "@/lib/api";
import { dateKey, formatInZone, formatTime, todayKey } from "@/lib/dates";
import { useConversationRoom } from "@/lib/realtime";
import { cn, roleLabel } from "@/lib/utils";

function stamp(value: string, tz: string) {
  return dateKey(value, tz) === todayKey(tz) ? formatTime(value, tz) : formatInZone(value, "d MMM", tz);
}

function ConversationList({ items, basePath, activeId }: { items: ConversationSummary[]; basePath: string; activeId?: string }) {
  const { user } = useShell();
  if (!items.length) return <p className="px-4 py-10 text-center text-sm text-muted">No conversations yet. Start one with the + button.</p>;
  return (
    <ul className="divide-y divide-line/70">
      {items.map((c) => {
        const other = c.type === "DIRECT" ? c.participants.find((p) => p.id !== user.id) : null;
        return (
          <li key={c.id}>
            <Link
              to={`${basePath}/${c.id}`}
              preventScrollReset
              aria-current={activeId === c.id ? "page" : undefined}
              className={cn("flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-primary-50/60", activeId === c.id && "bg-primary-50")}
            >
              {c.type === "COURSE" ? (
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-light text-primary">
                  <Users className="h-5 w-5" />
                </span>
              ) : (
                <Avatar name={c.title} src={c.avatarUrl ?? other?.avatarUrl} size={44} />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className={cn("truncate text-sm text-ink", c.unreadCount ? "font-bold" : "font-semibold")}>{c.title}</p>
                  {c.lastMessageAt ? <span className="shrink-0 text-[11px] text-muted">{stamp(c.lastMessageAt, user.timeZone)}</span> : null}
                </div>
                <div className="mt-0.5 flex items-center justify-between gap-2">
                  <p className={cn("min-w-0 truncate text-xs", c.unreadCount ? "font-medium text-ink-soft" : "text-muted")}>
                    {c.lastMessage ? `${c.lastMessage.mine ? "You: " : c.type === "COURSE" ? `${c.lastMessage.senderName}: ` : ""}${c.lastMessage.body || "Attachment"}` : "No messages yet"}
                  </p>
                  {c.unreadCount ? (
                    <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-bold text-white">{c.unreadCount}</span>
                  ) : other ? (
                    <span className="shrink-0 text-[10px] font-medium text-muted-light">{roleLabel(other.role)}</span>
                  ) : (
                    <span className="shrink-0 text-[10px] font-medium text-muted-light">{c.participantCount} members</span>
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

function Thread({ conversation, basePath }: { conversation: ConversationSummary; basePath: string }) {
  const { user } = useShell();
  const tz = user.timeZone;
  const qc = useQueryClient();
  const bottom = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [attachment, setAttachment] = useState<{ id: string; name: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  useConversationRoom(conversation.id);

  const pages = useInfiniteQuery({
    queryKey: ["messages", conversation.id],
    queryFn: ({ pageParam }) => api.messages.list(conversation.id, { before: pageParam ?? undefined, limit: 40 }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.hasMore ? last.nextBefore : null),
  });
  const messages: Message[] = (pages.data?.pages ?? []).slice().reverse().flatMap((p) => p.messages);
  const newest = messages[messages.length - 1]?.id;

  const markRead = useMutation({ mutationFn: () => api.messages.markRead(conversation.id), onSuccess: () => qc.invalidateQueries({ queryKey: ["conversations"] }) });
  const { mutate: read } = markRead;
  useEffect(() => {
    if (newest) {
      read();
      bottom.current?.scrollIntoView({ block: "end" });
    }
  }, [newest, read]);

  const send = useMutation({
    mutationFn: (body: { body: string; attachmentFileIds?: string[] }) => api.messages.send(conversation.id, { ...body, clientId: crypto.randomUUID() }),
    onSuccess: () => {
      setText("");
      setAttachment(null);
      void qc.invalidateQueries({ queryKey: ["messages", conversation.id] });
      void qc.invalidateQueries({ queryKey: ["conversations"] });
    },
  });

  const upload = async (file: File) => {
    setUploadError(null);
    if (file.size > UPLOAD_RULES.MESSAGE_ATTACHMENT.maxBytes) return setUploadError("Attachments are limited to 20 MB.");
    setUploading(true);
    try {
      const saved = await api.files.upload(file, "MESSAGE_ATTACHMENT");
      setAttachment({ id: saved.id, name: saved.originalName });
    } catch (e) {
      setUploadError(errorMessage(e));
    } finally {
      setUploading(false);
    }
  };

  const submit = () => {
    const body = text.trim();
    if (!body && !attachment) return;
    send.mutate({ body, attachmentFileIds: attachment ? [attachment.id] : undefined });
  };

  const other = conversation.type === "DIRECT" ? conversation.participants.find((p) => p.id !== user.id) : null;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex items-center gap-3 border-b border-line px-4 py-3">
        <Link to={basePath} aria-label="Back to chats" className="flex h-9 w-9 items-center justify-center rounded-xl text-ink hover:bg-primary-50 md:hidden">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        {conversation.type === "COURSE" ? (
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-light text-primary">
            <Users className="h-5 w-5" />
          </span>
        ) : (
          <Avatar name={conversation.title} src={other?.avatarUrl} size={40} />
        )}
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink">{conversation.title}</p>
          <p className="truncate text-xs text-muted">{other ? roleLabel(other.role) : `${conversation.participantCount} members`}</p>
        </div>
      </header>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-4 py-5 sm:px-6">
        {pages.hasNextPage ? (
          <div className="flex justify-center">
            <button type="button" onClick={() => void pages.fetchNextPage()} disabled={pages.isFetchingNextPage} className="rounded-full bg-background px-3 py-1 text-[11px] font-medium text-primary">
              {pages.isFetchingNextPage ? "Loading…" : "Load earlier messages"}
            </button>
          </div>
        ) : null}
        {pages.isPending ? <PageLoader /> : null}
        {!pages.isPending && messages.length === 0 ? <p className="py-10 text-center text-sm text-muted">Say hello 👋</p> : null}
        {messages.map((m, i) => {
          const day = formatInZone(m.createdAt, "EEEE, d MMM", tz);
          const showDay = i === 0 || formatInZone(messages[i - 1].createdAt, "EEEE, d MMM", tz) !== day;
          const read = m.readBy.some((r) => r.userId !== user.id);
          return (
            <div key={m.id}>
              {showDay ? (
                <div className="my-4 flex justify-center">
                  <span className="rounded-full bg-background px-3 py-1 text-[11px] font-medium text-muted">{dateKey(m.createdAt, tz) === todayKey(tz) ? "Today" : day}</span>
                </div>
              ) : null}
              <div className={cn("flex", m.mine ? "justify-end" : "justify-start")}>
                <div className={cn("max-w-[80%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed sm:max-w-[65%]", m.mine ? "rounded-br-md bg-primary text-white" : "rounded-bl-md bg-background text-ink")}>
                  {!m.mine && conversation.type === "COURSE" ? <p className="mb-0.5 text-[11px] font-semibold text-primary">{m.sender.fullName}</p> : null}
                  {m.deleted ? <p className="italic opacity-70">Message deleted</p> : m.body ? <p className="whitespace-pre-wrap break-words">{m.body}</p> : null}
                  {m.attachments.map((f) => (
                    <a
                      key={f.id}
                      href={`/api/v1/files/${f.id}/content`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={cn("mt-1 flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium underline-offset-2 hover:underline", m.mine ? "bg-white/15" : "bg-card")}
                    >
                      <Paperclip className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{f.originalName}</span>
                    </a>
                  ))}
                  <p className={cn("mt-1 flex items-center justify-end gap-1 text-[10px]", m.mine ? "text-white/70" : "text-muted")}>
                    {m.editedAt ? "edited · " : ""}
                    {formatTime(m.createdAt, tz)}
                    {m.mine ? read ? <CheckCheck className="h-3 w-3" aria-label="Read" /> : <Check className="h-3 w-3" aria-label="Sent" /> : null}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
        <div ref={bottom} />
      </div>
      <form
        className="pb-safe border-t border-line bg-card p-3 sm:p-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {send.isError ? <p className="mb-2 text-xs font-medium text-danger">{errorMessage(send.error)}</p> : null}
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
            accept={UPLOAD_RULES.MESSAGE_ATTACHMENT.mime.join(",")}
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
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit();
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
            disabled={uploading || send.isPending || (!text.trim() && !attachment)}
            aria-label="Send message"
            className="bg-brand-gradient flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white shadow-fab disabled:opacity-50"
          >
            <SendHorizontal className="h-5 w-5" />
          </button>
        </div>
      </form>
    </div>
  );
}

function ContactPicker({ basePath }: { basePath: string }) {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const contacts = useQuery({ queryKey: ["contacts", search], queryFn: () => api.messages.contacts({ search: search || undefined }) });
  const open = useMutation({ mutationFn: (participantId: string) => api.messages.open({ participantId }), onSuccess: (c) => navigate(`${basePath}/${c.id}`, { replace: true }) });
  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex items-center gap-3 border-b border-line px-4 py-3">
        <Link to={basePath} aria-label="Back to chats" className="flex h-9 w-9 items-center justify-center rounded-xl text-ink hover:bg-primary-50">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <p className="text-sm font-semibold text-ink">New conversation</p>
      </header>
      <div className="border-b border-line p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search people…" aria-label="Search people" className="h-10 pl-10" autoFocus />
        </div>
      </div>
      <ul className="min-h-0 flex-1 divide-y divide-line/70 overflow-y-auto">
        {contacts.isPending ? <PageLoader /> : null}
        {(contacts.data ?? []).map((p) => (
          <li key={p.id}>
            <button type="button" disabled={open.isPending} onClick={() => open.mutate(p.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-primary-50/60">
              <Avatar name={p.fullName} src={p.avatarUrl} size={40} />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">{p.fullName}</p>
                <p className="text-xs text-muted">{roleLabel(p.role)}</p>
              </div>
            </button>
          </li>
        ))}
        {contacts.data?.length === 0 ? <li className="px-4 py-10 text-center text-sm text-muted">Nobody found.</li> : null}
      </ul>
      {open.isError ? <p className="border-t border-line p-3 text-xs text-danger">{errorMessage(open.error)}</p> : null}
    </div>
  );
}

export function MessagesPage() {
  const { user } = useShell();
  const { conversationId } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const basePath = `/${user.segment}/messages`;
  const [search, setSearch] = useState("");
  const conversations = useQuery({ queryKey: ["conversations", search], queryFn: () => api.messages.conversations(search || undefined), refetchInterval: 60_000 });
  const to = params.get("to");
  const openDirect = useMutation({ mutationFn: (participantId: string) => api.messages.open({ participantId }), onSuccess: (c) => navigate(`${basePath}/${c.id}`, { replace: true }) });
  const { mutate: startDirect } = openDirect;
  useEffect(() => {
    if (to && !conversationId) startDirect(to);
  }, [to, conversationId, startDirect]);

  const isNew = conversationId === "new";
  const active = !isNew ? conversations.data?.find((c) => c.id === conversationId) : undefined;
  const single = useQuery({
    queryKey: ["conversations", "one", conversationId],
    queryFn: async (): Promise<ConversationSummary> => {
      const raw = (await api.messages.conversation(conversationId!)) as { id: string; type: "DIRECT" | "COURSE"; title?: string | null; course: ConversationSummary["course"]; participants: ConversationSummary["participants"] };
      const other = raw.participants.find((p) => p.id !== user.id);
      return {
        id: raw.id,
        type: raw.type,
        title: raw.title ?? raw.course?.title ?? other?.fullName ?? "Conversation",
        course: raw.course,
        participants: raw.participants,
        participantCount: raw.participants.length,
        avatarUrl: raw.type === "DIRECT" ? other?.avatarUrl ?? null : null,
        lastMessage: null,
        lastMessageAt: null,
        unreadCount: 0,
        muted: false,
      };
    },
    enabled: Boolean(conversationId && !isNew && conversations.isSuccess && !active),
  });
  const current = active ?? single.data;
  if (single.isError) return <Navigate to={basePath} replace />;

  const pane = isNew ? (
    <ContactPicker basePath={basePath} />
  ) : current ? (
    <Thread key={current.id} conversation={current} basePath={basePath} />
  ) : conversationId ? (
    <PageLoader />
  ) : (
    <div className="hidden h-full items-center justify-center text-sm text-muted md:flex">Select a conversation to start messaging.</div>
  );

  return (
    <>
      <PageHeader title="Messages" subtitle="Chat with your teachers, students and classmates" backHref={`/${user.segment}/dashboard`} hideMobile={Boolean(conversationId)} />
      <div className="-mx-5 flex h-[calc(100dvh-15.5rem)] min-h-[420px] overflow-hidden border-y border-line bg-card sm:-mx-6 md:mx-0 md:h-[calc(100dvh-14rem)] md:rounded-card md:border md:shadow-card">
        <aside className={cn("w-full shrink-0 flex-col border-line md:flex md:w-[320px] md:border-r", conversationId ? "hidden" : "flex")}>
          <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
            <p className="text-[15px] font-semibold text-ink">Chats</p>
            <Link to={`${basePath}/new`} aria-label="New conversation" className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-light text-primary hover:bg-[#e6e2ff]">
              <Plus className="h-5 w-5" />
            </Link>
          </div>
          <div className="border-b border-line p-3">
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search chats…" aria-label="Search chats" className="h-9" />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {conversations.isPending ? <PageLoader /> : <ConversationList items={conversations.data ?? []} basePath={basePath} activeId={conversationId} />}
          </div>
        </aside>
        <section className={cn("min-w-0 flex-1 flex-col md:flex", conversationId ? "flex" : "hidden")}>{pane}</section>
      </div>
    </>
  );
}
