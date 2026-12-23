"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Award, BookOpen, ClipboardList, Megaphone, MessageSquareText, Sparkles, Trash2, Video } from "lucide-react";
import { deleteNotification, markNotificationRead } from "@/lib/actions/notifications";
import type { AppNotification, NotificationType } from "@/lib/types";
import { cn } from "@/lib/utils";

const meta: Record<NotificationType, { Icon: typeof Award; cls: string }> = {
  announcement: { Icon: Megaphone, cls: "bg-warning-light text-warning-600" },
  assignment: { Icon: ClipboardList, cls: "bg-primary-light text-primary" },
  grade: { Icon: Award, cls: "bg-success-light text-success-600" },
  message: { Icon: MessageSquareText, cls: "bg-info-light text-info" },
  live_class: { Icon: Video, cls: "bg-danger-light text-danger" },
  achievement: { Icon: Sparkles, cls: "bg-warning-light text-warning-600" },
  system: { Icon: BookOpen, cls: "bg-primary-light text-primary" },
};

export function NotificationItem({ notification, time }: { notification: AppNotification; time: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const { Icon, cls } = meta[notification.type] ?? meta.system;
  const open = () =>
    start(async () => {
      if (!notification.is_read) await markNotificationRead(notification.id);
      if (notification.link?.startsWith("/")) router.push(notification.link);
      else router.refresh();
    });
  return (
    <div
      className={cn(
        "group flex items-start gap-3.5 rounded-2xl border p-3.5 transition-colors",
        notification.is_read ? "border-line/70 bg-card" : "border-primary/20 bg-primary-50/70",
        pending && "opacity-60",
      )}
    >
      <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", cls)}>
        <Icon className="h-[18px] w-[18px]" />
      </span>
      <button type="button" onClick={open} className="min-w-0 flex-1 text-left">
        <p className="flex items-center gap-2 text-sm font-semibold text-ink">
          {notification.title}
          {!notification.is_read ? <span className="h-2 w-2 shrink-0 rounded-full bg-primary" aria-label="Unread" /> : null}
        </p>
        {notification.message ? <p className="mt-0.5 line-clamp-2 text-[13px] text-ink-soft">{notification.message}</p> : null}
        <p className="mt-1 text-[11px] text-muted">{time}</p>
      </button>
      <button
        type="button"
        aria-label="Delete notification"
        disabled={pending}
        onClick={() => start(async () => void (await deleteNotification(notification.id)))}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted opacity-100 hover:bg-danger-light hover:text-danger md:opacity-0 md:group-hover:opacity-100 md:focus:opacity-100"
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  );
}
