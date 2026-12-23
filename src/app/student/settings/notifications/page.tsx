import type { Metadata } from "next";
import { SettingsNotificationsPage } from "@/components/settings/settings-pages";

export const metadata: Metadata = { title: "Notification Settings" };

export default function Page() {
  return <SettingsNotificationsPage role="student" />;
}
