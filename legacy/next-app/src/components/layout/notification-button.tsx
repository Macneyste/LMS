"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  Award,
  Bell,
  BookOpen,
  CheckCheck,
  ClipboardList,
  Megaphone,
  MessageSquareText,
  Sparkles,
  Video,
} from "lucide-react";
import { Dropdown } from "@/components/ui/dropdown";
import { createClient } from "@/lib/supabase/client";
import { relativeTime } from "@/lib/dates";
import type { AppNotification, NotificationType } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useShell } from "./shell-context";

const typeIcon: Record<NotificationType, typeof Bell> = {
  announcement: Megaphone,
  assignment: ClipboardList,
  grade: Award,
  message: MessageSquareText,
  live_class: Video,
  achievement: Sparkles,
  system: BookOpen,
};

export function NotificationButton() {
  const { user, unreadNotifications } = useShell();
  const router = useRouter();
  const [unread, setUnread] = useState(unreadNotifications);
  const [items, setItems] = useState<AppNotification[] | null>(null);

  useEffect(() => setUnread(unreadNotifications), [unreadNotifications]);

  const load = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("notifications")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(8);
    setItems((data as AppNotification[]) ?? []);
  }, []);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`notifications:${user.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` },
        (payload) => {
          setUnread((count) => count + 1);
          setItems((current) => (current ? [payload.new as AppNotification, ...current].slice(0, 8) : current));
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [user.id]);

  const markAllRead = async () => {
    const supabase = createClient();
    await supabase.from("notifications").update({ is_read: true }).eq("user_id", user.id).eq("is_read", false);
    setUnread(0);
    setItems((current) => current?.map((n) => ({ ...n, is_read: true })) ?? current);
    router.refresh();
  };

  const open = async (notification: AppNotification, close: () => void) => {
    close();
    if (!notification.is_read) {
      const supabase = createClient();
      await supabase.from("notifications").update({ is_read: true }).eq("id", notification.id);
      setUnread((count) => Math.max(0, count - 1));
      setItems((current) => current?.map((n) => (n.id === notification.id ? { ...n, is_read: true } : n)) ?? current);
    }
    if (notification.link) router.push(notification.link);
  };

  return (
    <Dropdown
      label="Notifications"
      className="w-[min(360px,calc(100vw-2rem))] p-0"
      trigger={({ toggle, open: isOpen }) => (
        <button
          type="button"
          aria-label={unread ? `Notifications (${unread} unread)` : "Notifications"}
          aria-expanded={isOpen}
          onClick={() => {
            if (!isOpen && items === null) void load();
            toggle();
          }}
          className="relative flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-card text-ink-soft transition-colors hover:text-primary"
        >
          <Bell className="h-5 w-5" strokeWidth={1.9} />
          {unread > 0 ? (
            <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold leading-none text-white ring-2 ring-background">
              {unread > 9 ? "9+" : unread}
            </span>
          ) : null}
        </button>
      )}
    >
      {(close) => (
        <div>
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="text-sm font-semibold text-ink">Notifications</p>
            <button
              type="button"
              onClick={markAllRead}
              disabled={unread === 0}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary disabled:text-muted-light"
            >
              <CheckCheck className="h-3.5 w-3.5" /> Mark all read
            </button>
          </div>
          <ul className="max-h-[380px] overflow-y-auto py-1">
            {items === null ? (
              <li className="px-4 py-6 text-center text-xs text-muted">Loading…</li>
            ) : items.length === 0 ? (
              <li className="px-4 py-6 text-center text-xs text-muted">You are all caught up.</li>
            ) : (
              items.map((n) => {
                const Icon = typeIcon[n.type] ?? Bell;
                return (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => open(n, close)}
                      className="flex w-full gap-3 px-4 py-3 text-left hover:bg-primary-50"
                    >
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-light text-primary">
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={cn("block truncate text-[13px] text-ink", !n.is_read && "font-semibold")}>
                          {n.title}
                        </span>
                        {n.message ? <span className="line-clamp-2 text-xs text-muted">{n.message}</span> : null}
                        <span className="mt-0.5 block text-[11px] text-muted-light">{relativeTime(n.created_at)}</span>
                      </span>
                      {!n.is_read ? <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-primary" /> : null}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
          <Link
            href={`/${user.role}/notifications`}
            onClick={close}
            className="block border-t border-line px-4 py-2.5 text-center text-xs font-semibold text-primary hover:bg-primary-50"
          >
            View all notifications
          </Link>
        </div>
      )}
    </Dropdown>
  );
}
