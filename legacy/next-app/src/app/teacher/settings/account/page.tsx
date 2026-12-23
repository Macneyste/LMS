import type { Metadata } from "next";
import { SettingsAccountPage } from "@/components/settings/settings-pages";

export const metadata: Metadata = { title: "Account & Security" };

export default function Page() {
  return <SettingsAccountPage role="teacher" />;
}
