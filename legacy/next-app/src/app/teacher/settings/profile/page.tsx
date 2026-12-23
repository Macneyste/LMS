import type { Metadata } from "next";
import { SettingsProfilePage } from "@/components/settings/settings-pages";

export const metadata: Metadata = { title: "Edit Profile" };

export default function Page() {
  return <SettingsProfilePage role="teacher" />;
}
