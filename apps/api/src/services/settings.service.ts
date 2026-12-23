import { DEFAULT_ATTENDANCE_RULES, DEFAULT_GRADE_SCALE } from "@learnova/constants";
import type { SystemSettings, SystemSettingsInput } from "@learnova/validation";
import { prisma } from "../lib/prisma";
import { env } from "../config/env";

export const DEFAULT_SYSTEM_SETTINGS: SystemSettings = {
  institution: {
    name: "Learnova",
    shortName: "Learnova",
    supportEmail: "support@learnova.local",
    website: null,
    address: null,
    phone: null,
  },
  academic: {
    currentTermName: "Current term",
    defaultTimezone: "UTC",
    weekStartsOn: 0,
    allowStudentMessaging: true,
  },
  grading: {
    scale: DEFAULT_GRADE_SCALE,
    passPoints: 5,
  },
  attendance: {
    ...DEFAULT_ATTENDANCE_RULES,
    minimumPercentage: 75,
  },
  notifications: {
    emailEnabled: true,
    pushEnabled: true,
    deadlineReminderHours: 24,
    classReminderMinutes: 30,
  },
  security: {
    sessionDays: 30,
    maxFailedLogins: 5,
    lockMinutes: 15,
  },
};

type Key = keyof SystemSettings;
const KEYS = Object.keys(DEFAULT_SYSTEM_SETTINGS) as Key[];

let cache: { value: SystemSettings; at: number } | null = null;
const TTL = env.NODE_ENV === "test" ? 0 : 30_000;

export async function getSystemSettings(): Promise<SystemSettings> {
  if (cache && Date.now() - cache.at < TTL) return cache.value;
  const rows = await prisma.systemSetting.findMany({ where: { key: { in: KEYS } } });
  const value = structuredClone(DEFAULT_SYSTEM_SETTINGS);
  for (const row of rows) {
    const key = row.key as Key;
    if (row.value && typeof row.value === "object") {
      (value as Record<Key, unknown>)[key] = { ...value[key], ...(row.value as object) };
    }
  }
  cache = { value, at: Date.now() };
  return value;
}

export async function updateSystemSettings(input: SystemSettingsInput, actorId: string): Promise<SystemSettings> {
  const current = await getSystemSettings();
  await prisma.$transaction(
    (Object.entries(input) as [Key, object | undefined][])
      .filter(([, v]) => v !== undefined)
      .map(([key, v]) =>
        prisma.systemSetting.upsert({
          where: { key },
          create: { key, value: { ...current[key], ...v } as object, updatedById: actorId },
          update: { value: { ...current[key], ...v } as object, updatedById: actorId },
        }),
      ),
  );
  cache = null;
  return getSystemSettings();
}

export function clearSettingsCache() {
  cache = null;
}
