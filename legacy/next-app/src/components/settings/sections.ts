import { Bell, CircleHelp, KeyRound, Settings2, ShieldCheck, Trophy, UserRound, type LucideIcon } from "lucide-react";
import type { Role } from "@/lib/types";

export interface SettingsSection {
  key: string;
  label: string;
  description: string;
  href: string;
  icon: LucideIcon;
  tone: string;
}

export function settingsSections(role: Role): SettingsSection[] {
  const base = `/${role}/settings`;
  const list: SettingsSection[] = [
    { key: "profile", label: "Edit Profile", description: "Name and profile photo", href: `${base}/profile`, icon: UserRound, tone: "bg-primary-light text-primary" },
    { key: "account", label: "Account & Security", description: "Password and timezone", href: `${base}/account`, icon: KeyRound, tone: "bg-info-light text-info" },
    { key: "notifications", label: "Notifications", description: "Choose what you hear about", href: `${base}/notifications`, icon: Bell, tone: "bg-warning-light text-warning-600" },
    { key: "privacy", label: "Privacy", description: "Control what others can see", href: `${base}/privacy`, icon: ShieldCheck, tone: "bg-success-light text-success-600" },
  ];
  if (role === "student") {
    list.push({ key: "achievements", label: "Achievements", description: "Badges you have earned", href: "/student/achievements", icon: Trophy, tone: "bg-warning-light text-warning-600" });
  }
  if (role === "admin") {
    list.push({ key: "platform", label: "Platform Settings", description: "Institution, term and messaging", href: `${base}/platform`, icon: Settings2, tone: "bg-primary-light text-primary" });
  }
  list.push({ key: "help", label: "Help & Support", description: "FAQs and contact support", href: `${base}/help`, icon: CircleHelp, tone: "bg-danger-light text-danger" });
  return list;
}
