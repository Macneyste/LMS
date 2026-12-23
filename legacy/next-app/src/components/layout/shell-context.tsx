"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { Role } from "@/lib/types";

export interface ShellUser {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  role: Role;
  timeZone: string;
}

interface ShellValue {
  user: ShellUser;
  unreadNotifications: number;
}

const ShellContext = createContext<ShellValue | null>(null);

export function ShellProvider({ value, children }: { value: ShellValue; children: ReactNode }) {
  return <ShellContext.Provider value={value}>{children}</ShellContext.Provider>;
}

export function useShell() {
  const value = useContext(ShellContext);
  if (!value) throw new Error("useShell must be used inside <AppShell>");
  return value;
}
