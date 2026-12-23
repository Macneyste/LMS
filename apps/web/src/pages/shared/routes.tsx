import type { RouteObject } from "react-router";
import type { Role } from "@/lib/types";
import { page } from "@/lib/lazy";

const live = () => import("./live-classes");
const messages = () => import("./messages");
const inbox = () => import("./inbox");
const settings = () => import("./settings");

/** Pages every role shares; staff-only and admin-only entries are filtered by role. */
export function sharedRoutes(role: Role): RouteObject[] {
  const staff = role !== "STUDENT";
  return [
    { path: "live-classes", ...page(live, "LiveClassesPage") },
    ...(staff
      ? [
          { path: "live-classes/new", ...page(live, "LiveClassNewPage") },
          { path: "live-classes/:classId/edit", ...page(live, "LiveClassEditPage") },
        ]
      : []),
    { path: "live-classes/:classId", ...page(live, "LiveClassDetailPage") },
    { path: "calendar", ...page(() => import("./calendar"), "CalendarPage") },
    { path: "resources", ...page(() => import("./resources"), "ResourcesPage") },
    { path: "messages", ...page(messages, "MessagesPage") },
    { path: "messages/new", ...page(messages, "MessagesPage") },
    { path: "messages/:conversationId", ...page(messages, "MessagesPage") },
    { path: "notifications", ...page(inbox, "NotificationsPage") },
    { path: "announcements", ...page(inbox, "AnnouncementsPage") },
    { path: "search", ...page(inbox, "SearchPage") },
    { path: "settings", ...page(settings, "SettingsOverviewPage") },
    { path: "settings/profile", ...page(settings, "ProfileSettingsPage") },
    { path: "settings/account", ...page(settings, "AccountSettingsPage") },
    { path: "settings/notifications", ...page(settings, "NotificationSettingsPage") },
    { path: "settings/privacy", ...page(settings, "PrivacySettingsPage") },
    { path: "settings/help", ...page(settings, "HelpPage") },
    ...(role === "ADMIN" ? [{ path: "settings/platform", ...page(settings, "PlatformSettingsPage") }] : []),
  ];
}
