import type { Metadata } from "next";
import { SettingsPrivacyPage } from "@/components/settings/settings-pages";

export const metadata: Metadata = { title: "Privacy" };

export default function Page() {
  return <SettingsPrivacyPage role="teacher" />;
}
