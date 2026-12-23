import type { Metadata } from "next";
import { SettingsHelpPage } from "@/components/settings/settings-pages";

export const metadata: Metadata = { title: "Help & Support" };

export default function Page() {
  return <SettingsHelpPage role="student" />;
}
