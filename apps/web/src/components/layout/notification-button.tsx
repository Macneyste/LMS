import { Link, useNavigate } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  Award,
  Bell,
  BookOpen,
  CalendarClock,
  CheckCheck,
  ClipboardList,
  Megaphone,
  MessageSquareText,
  Sparkles,
  UserCheck,
  Video,
} from "lucide-react";
import type { NotificationType } from "@learnova/constants";
import type { AppNotification } from "@learnova/shared-types";
import { Dropdown } from "@/components/ui/dropdown";
import { api } from "@/lib/api";
import { relativeTime } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { roleHref, useShell } from "./shell-context";

export const notificationIcon: Record<NotificationType, typeof Bell> = {
  ENROLLMENT: BookOpen,
  ASSIGNMENT: ClipboardList,
  DEADLINE: CalendarClock,
  SUBMISSION: ClipboardList,
  GRADE: Award,
  FEEDBACK: MessageSquareText,
  LIVE_CLASS: Video,
  ATTENDANCE: UserCheck,
  MESSAGE: MessageSquareText,
  ANNOUNCEMENT: Megaphone,
  STUDY_REMINDER: CalendarClock,
  ACHIEVEMENT: Sparkles,
  SYSTEM: Bell,
};

export function useUnreadCount() {
  return useQuery({ queryKey: ["notifications", "unread"], queryFn: api.notifications.unreadCount, select: (d) => d.unread });
}

export function NotificationButton() {
  const { user } = useShell();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [opened, setOpened] = useState(false);
  const unread = useUnreadCount().data ?? 0;
  const items = useQuery({
    queryKey: ["notifications", "recent"],
    queryFn: () => api.notifications.list({ pageSize: 8 }),
    enabled: opened,
    select: (page) => page.data,
  });

  const refresh = () => qc.invalidateQueries({ queryKey: ["notifications"] });
  const readAll = useMutation({ mutationFn: api.notifications.readAll, onSuccess: refresh });
  const readOne = useMutation({ mutationFn: api.notifications.read, onSuccess: refresh });

  const open = (n: AppNotification, close: () => void) => {
    close();
    if (!n.readAt) readOne.mutate(n.id);
    const href = roleHref(user.segment, n.link);
    if (href) navigate(href);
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
            setOpened(true);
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
              onClick={() => readAll.mutate()}
              disabled={unread === 0 || readAll.isPending}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary disabled:text-muted-light"
            >
              <CheckCheck className="h-3.5 w-3.5" /> Mark all read
            </button>
          </div>
          <ul className="max-h-[380px] overflow-y-auto py-1">
            {items.isLoading ? (
              <li className="px-4 py-6 text-center text-xs text-muted">Loading…</li>
            ) : items.isError ? (
              <li className="px-4 py-6 text-center text-xs text-danger">Notifications could not be loaded.</li>
            ) : !items.data?.length ? (
              <li className="px-4 py-6 text-center text-xs text-muted">You are all caught up.</li>
            ) : (
              items.data.map((n) => {
                const Icon = notificationIcon[n.type] ?? Bell;
                return (
                  <li key={n.id}>
                    <button type="button" onClick={() => open(n, close)} className="flex w-full gap-3 px-4 py-3 text-left hover:bg-primary-50">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-light text-primary">
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={cn("block truncate text-[13px] text-ink", !n.readAt && "font-semibold")}>{n.title}</span>
                        {n.body ? <span className="line-clamp-2 text-xs text-muted">{n.body}</span> : null}
                        <span className="mt-0.5 block text-[11px] text-muted-light">{relativeTime(n.createdAt)}</span>
                      </span>
                      {!n.readAt ? <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-primary" /> : null}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
          <Link
            to={`/${user.segment}/notifications`}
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
