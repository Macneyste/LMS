import { useEffect, useMemo, useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageSquarePlus, MessagesSquare, Search, Send } from "lucide-react-native";
import { ROLE_LABELS } from "@learnova/constants";
import { colors } from "@learnova/design-tokens";
import type { ConversationSummary, Message } from "@learnova/shared-types";
import { QueryView, Screen } from "@/components/screen";
import { Avatar, Body, Card, Empty, ErrorState, Heading, Loading, Muted } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { formatShortDate, formatTime, todayKey, dateKey } from "@/lib/format";
import { segmentOf, useMe } from "@/lib/session";

function when(iso: string, zone: string) {
  return dateKey(iso, zone) === todayKey(zone) ? formatTime(iso, zone) : formatShortDate(iso, zone);
}

function SearchField({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <View className="h-12 flex-row items-center gap-2 rounded-control border border-line-strong bg-card px-3.5">
      <Search color={colors.muted} size={18} />
      <TextInput
        accessibilityLabel={placeholder}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.mutedLight}
        autoCapitalize="none"
        autoCorrect={false}
        className="flex-1 font-sans text-[15px] text-ink"
      />
    </View>
  );
}

/** Conversations for every role, newest first, with unread counts. */
export function ConversationsScreen() {
  const me = useMe();
  const segment = segmentOf(me.role);
  const [search, setSearch] = useState("");
  const term = search.trim();
  const list = useQuery({ queryKey: ["conversations", term], queryFn: () => api.messages.conversations(term || undefined) });

  const newButton = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="New message"
      onPress={() => router.push(`/${segment}/messages/new` as never)}
      className="h-11 w-11 items-center justify-center rounded-[14px] bg-primary"
    >
      <MessageSquarePlus color="#fff" size={20} />
    </Pressable>
  );

  return (
    <Screen title="Messages" back right={newButton} onRefresh={() => void list.refetch()} refreshing={list.isRefetching}>
      <SearchField value={search} onChange={setSearch} placeholder="Search conversations" />
      <View className="mt-4">
        <QueryView query={list}>
          {(conversations) =>
            conversations.length === 0 ? (
              <Empty
                title={term ? "No conversations match" : "No messages yet"}
                message={term ? "Try another name or course." : "Start a conversation with a teacher, a classmate or the administrators."}
                icon={<MessagesSquare color={colors.mutedLight} size={28} />}
              />
            ) : (
              <View className="gap-3">
                {conversations.map((c) => (
                  <ConversationRow key={c.id} conversation={c} zone={me.timezone} onPress={() => router.push(`/${segment}/messages/${c.id}` as never)} />
                ))}
              </View>
            )
          }
        </QueryView>
      </View>
    </Screen>
  );
}

function ConversationRow({ conversation: c, zone, onPress }: { conversation: ConversationSummary; zone: string; onPress: () => void }) {
  const preview = c.lastMessage ? `${c.lastMessage.mine ? "You: " : c.type === "COURSE" ? `${c.lastMessage.senderName}: ` : ""}${c.lastMessage.body}` : "No messages yet";
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${c.title}${c.unreadCount ? `, ${c.unreadCount} unread` : ""}`} onPress={onPress}>
      <Card className="flex-row items-center gap-3">
        <Avatar name={c.title} url={c.avatarUrl} size={44} />
        <View className="flex-1 gap-0.5">
          <View className="flex-row items-center gap-2">
            <Heading className="flex-1 text-[15px]">{c.title}</Heading>
            {c.lastMessageAt ? <Muted>{when(c.lastMessageAt, zone)}</Muted> : null}
          </View>
          {c.course && c.type === "COURSE" ? <Muted numberOfLines={1}>{`${c.participantCount} members`}</Muted> : null}
          <View className="flex-row items-center gap-2">
            <Text numberOfLines={1} className={`flex-1 text-[13px] ${c.unreadCount ? "font-semibold text-ink" : "font-sans text-muted"}`}>
              {preview}
            </Text>
            {c.unreadCount ? (
              <View className="min-w-[22px] items-center rounded-full bg-primary px-1.5 py-0.5">
                <Text className="font-bold text-[11px] text-white">{c.unreadCount > 99 ? "99+" : c.unreadCount}</Text>
              </View>
            ) : null}
          </View>
        </View>
      </Card>
    </Pressable>
  );
}

/** One conversation: messages newest at the bottom, older pages on scroll, and a composer. */
export function ConversationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  const qc = useQueryClient();
  const [draft, setDraft] = useState("");
  const [sendError, setSendError] = useState<string | null>(null);

  const summary = useQuery({ queryKey: ["conversations", "summary"], queryFn: () => api.messages.conversations() });
  const conversation = summary.data?.find((c) => c.id === id);

  const pages = useInfiniteQuery({
    queryKey: ["messages", id],
    queryFn: ({ pageParam }) => api.messages.list(id, { limit: 30, before: pageParam ?? undefined }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.hasMore ? last.nextBefore : null),
    enabled: Boolean(id),
  });

  // Newest first for an inverted list.
  const messages = useMemo(() => (pages.data?.pages ?? []).flatMap((p) => [...p.messages].reverse()), [pages.data]);
  const newest = messages[0]?.id;

  const { mutate: markRead } = useMutation({
    mutationFn: () => api.messages.markRead(id),
    onSuccess: ({ read }) => {
      if (read) void qc.invalidateQueries({ queryKey: ["conversations"] });
    },
  });
  const lastMarked = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!newest || lastMarked.current === newest) return;
    lastMarked.current = newest;
    markRead();
  }, [newest, markRead]);

  const send = useMutation({
    mutationFn: (body: string) => api.messages.send(id, { body, clientId: `m-${Date.now()}` }),
    onMutate: () => setSendError(null),
    onSuccess: () => {
      setDraft("");
      void qc.invalidateQueries({ queryKey: ["messages", id] });
      void qc.invalidateQueries({ queryKey: ["conversations"] });
    },
    onError: (e) => setSendError(errorMessage(e, "Your message was not sent. Please try again.")),
  });

  const text = draft.trim();
  const title = conversation?.title ?? "Conversation";
  const subtitle = conversation ? (conversation.type === "COURSE" ? `${conversation.participantCount} members` : conversation.participants.map((p) => ROLE_LABELS[p.role]).join(", ")) : undefined;

  return (
    <Screen title={title} subtitle={subtitle} back scroll={false}>
      <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={Platform.OS === "ios" ? 8 : 0}>
        {pages.isPending ? (
          <Loading />
        ) : pages.isError ? (
          <ErrorState message={errorMessage(pages.error)} onRetry={() => void pages.refetch()} />
        ) : (
          <FlatList
            inverted
            data={messages}
            keyExtractor={(m) => m.id}
            className="flex-1"
            contentContainerClassName="gap-2 py-3"
            keyboardShouldPersistTaps="handled"
            onEndReached={() => {
              if (pages.hasNextPage && !pages.isFetchingNextPage) void pages.fetchNextPage();
            }}
            ListFooterComponent={pages.isFetchingNextPage ? <Loading label="Loading earlier messages…" /> : undefined}
            ListEmptyComponent={
              <View style={{ transform: [{ scaleY: -1 }] }}>
                <Empty title="Say hello" message="Messages you send here are delivered straight away." />
              </View>
            }
            renderItem={({ item }) => <Bubble message={item} zone={me.timezone} group={conversation?.type === "COURSE"} />}
          />
        )}
        {sendError ? (
          <Text accessibilityRole="alert" className="pb-1 font-medium text-[12px] text-danger-600">
            {sendError}
          </Text>
        ) : null}
        <View className="flex-row items-end gap-2 border-t border-line pb-3 pt-3">
          <TextInput
            accessibilityLabel="Message"
            value={draft}
            onChangeText={setDraft}
            placeholder="Write a message"
            placeholderTextColor={colors.mutedLight}
            multiline
            maxLength={5000}
            className="max-h-[120px] min-h-[44px] flex-1 rounded-control border border-line-strong bg-card px-3.5 py-2.5 font-sans text-[15px] text-ink"
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Send"
            accessibilityState={{ disabled: !text || send.isPending }}
            disabled={!text || send.isPending}
            onPress={() => send.mutate(text)}
            className="h-11 w-11 items-center justify-center rounded-[14px] bg-primary"
            style={{ opacity: !text || send.isPending ? 0.5 : 1 }}
          >
            <Send color="#fff" size={18} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

function Bubble({ message: m, zone, group }: { message: Message; zone: string; group: boolean }) {
  const read = m.mine && m.readBy.some((r) => r.userId !== m.sender.id);
  return (
    <View className={`max-w-[82%] gap-1 ${m.mine ? "self-end" : "self-start"}`}>
      {group && !m.mine ? <Muted className="px-1">{m.sender.displayName}</Muted> : null}
      <View className={`rounded-[16px] px-3.5 py-2.5 ${m.mine ? "bg-primary" : "border border-line bg-card"}`}>
        <Text className={`font-sans text-[15px] ${m.mine ? "text-white" : "text-ink"} ${m.deleted ? "italic" : ""}`}>{m.deleted ? "This message was deleted" : m.body}</Text>
        {m.attachments.length ? <Text className={`mt-1 font-medium text-[12px] ${m.mine ? "text-white" : "text-primary"}`}>{`${m.attachments.length} attachment${m.attachments.length === 1 ? "" : "s"}`}</Text> : null}
      </View>
      <Muted className={`px-1 text-[11px] ${m.mine ? "text-right" : ""}`}>{`${when(m.createdAt, zone)}${read ? " · Read" : ""}`}</Muted>
    </View>
  );
}

/** Pick someone to message. The API lists only people this user is allowed to contact. */
export function NewMessageScreen() {
  const me = useMe();
  const segment = segmentOf(me.role);
  const [search, setSearch] = useState("");
  const term = search.trim();
  const contacts = useQuery({ queryKey: ["conversations", "contacts", term], queryFn: () => api.messages.contacts({ search: term || undefined }) });
  const open = useMutation({
    mutationFn: (participantId: string) => api.messages.open({ participantId }),
    onSuccess: ({ id }) => router.replace(`/${segment}/messages/${id}` as never),
  });

  return (
    <Screen title="New message" back>
      <SearchField value={search} onChange={setSearch} placeholder="Search people" />
      {open.isError ? <Body className="mt-3 text-danger-600">{errorMessage(open.error)}</Body> : null}
      <View className="mt-4">
        <QueryView query={contacts}>
          {(people) =>
            people.length === 0 ? (
              <Empty title="Nobody found" message="You can message your teachers, your classmates and the administrators." />
            ) : (
              <View className="gap-3">
                {people
                  .filter((p) => p.id !== me.id)
                  .map((p) => (
                    <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`Message ${p.fullName}`} disabled={open.isPending} onPress={() => open.mutate(p.id)}>
                      <Card className="flex-row items-center gap-3">
                        <Avatar name={p.fullName} url={p.avatarUrl} size={40} />
                        <View className="flex-1">
                          <Heading className="text-[15px]">{p.displayName}</Heading>
                          <Muted>{ROLE_LABELS[p.role]}</Muted>
                        </View>
                      </Card>
                    </Pressable>
                  ))}
              </View>
            )
          }
        </QueryView>
      </View>
    </Screen>
  );
}
