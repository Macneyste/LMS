import type { SupabaseClient } from "@supabase/supabase-js";
import { BellOff } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { TabLinks } from "@/components/ui/tabs";
import { dateKey, formatInZone, relativeTime, shiftDateKey, todayKey } from "@/lib/dates";
import type { AppNotification, Role } from "@/lib/types";
import { NotificationBulkActions } from "./notification-bulk-actions";
import { NotificationItem } from "./notification-item";

export async function NotificationsView({
  supabase,
  userId,
  role,
  timeZone,
  filter,
}: {
  supabase: SupabaseClient;
  userId: string;
  role: Role;
  timeZone: string;
  filter?: string;
}) {
  const unreadOnly = filter === "unread";
  const { data } = await supabase.from("notifications").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(200);
  const all = (data ?? []) as AppNotification[];
  const unread = all.filter((n) => !n.is_read).length;
  const list = unreadOnly ? all.filter((n) => !n.is_read) : all;
  const today = todayKey(timeZone);
  const yesterday = shiftDateKey(today, -1);
  const groups = new Map<string, AppNotification[]>();
  for (const n of list) {
    const key = dateKey(n.created_at, timeZone);
    const label = key === today ? "Today" : key === yesterday ? "Yesterday" : formatInZone(n.created_at, "dd MMM yyyy", timeZone);
    groups.set(label, [...(groups.get(label) ?? []), n]);
  }
  const base = `/${role}/notifications`;

  return (
    <div className="max-w-3xl">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <TabLinks
          tabs={[
            { label: "All", href: base, active: !unreadOnly, count: all.length },
            { label: "Unread", href: `${base}?filter=unread`, active: unreadOnly, count: unread },
          ]}
        />
        <NotificationBulkActions unread={unread} read={all.length - unread} />
      </div>
      {list.length === 0 ? (
        <EmptyState icon={<BellOff />} title={unreadOnly ? "You're all caught up" : "No notifications yet"} />
      ) : (
        <div className="space-y-6">
          {[...groups.entries()].map(([label, items]) => (
            <section key={label}>
              <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-muted">{label}</h2>
              <ul className="space-y-2.5">
                {items.map((n) => (
                  <li key={n.id}>
                    <NotificationItem notification={n} time={relativeTime(n.created_at)} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
