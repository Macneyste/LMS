"use client";

import { useTransition } from "react";
import { CheckCheck, Trash2 } from "lucide-react";
import { clearReadNotifications, markAllNotificationsRead } from "@/lib/actions/notifications";
import { Button } from "@/components/ui/button";

export function NotificationBulkActions({ unread, read }: { unread: number; read: number }) {
  const [pending, start] = useTransition();
  return (
    <div className="flex gap-2">
      <Button size="sm" variant="secondary" disabled={pending || !unread} onClick={() => start(async () => void (await markAllNotificationsRead()))}>
        <CheckCheck className="h-4 w-4" /> Mark all read
      </Button>
      <Button
        size="sm"
        variant="ghost"
        disabled={pending || !read}
        onClick={() => {
          if (confirm("Delete all read notifications?")) start(async () => void (await clearReadNotifications()));
        }}
      >
        <Trash2 className="h-4 w-4" /> Clear read
      </Button>
    </div>
  );
}
