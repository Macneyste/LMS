import { z } from "zod";
import { NOTIFICATION_TYPES } from "@learnova/constants";
import { email, optionalText, optionalUrl, timezone, trimmed } from "./common";

export const notificationPreferenceSchema = z.object({
  type: z.enum(NOTIFICATION_TYPES),
  inApp: z.boolean(),
  email: z.boolean(),
  push: z.boolean(),
});
export type NotificationPreferenceInput = z.infer<typeof notificationPreferenceSchema>;

export const userSettingsSchema = z
  .object({
    timezone,
    locale: z.string().trim().min(2).max(16),
    profileVisibility: z.enum(["PUBLIC", "COURSE", "PRIVATE"]),
    showEmail: z.boolean(),
    showOnlineStatus: z.boolean(),
    studyReminders: z.boolean(),
    weeklyDigest: z.boolean(),
    notificationPreferences: z.array(notificationPreferenceSchema).max(NOTIFICATION_TYPES.length),
  })
  .partial();
export type UserSettingsInput = z.infer<typeof userSettingsSchema>;

const gradeBand = z.object({
  letter: z.string().trim().min(1).max(3),
  minPoints: z.number().min(0).max(10),
  label: z.string().trim().max(40),
});

export const institutionSettings = z.object({
  name: trimmed(160, "Institution name"),
  shortName: optionalText(40),
  supportEmail: email,
  website: optionalUrl,
  address: optionalText(500),
  phone: optionalText(40),
});

export const academicSettings = z.object({
  currentTermName: trimmed(120, "Term"),
  defaultTimezone: timezone,
  weekStartsOn: z.number().int().min(0).max(6),
  allowStudentMessaging: z.boolean(),
});

export const gradingSettings = z.object({
  scale: z.array(gradeBand).min(2).max(12),
  passPoints: z.number().min(0).max(10),
});

export const attendanceSettings = z.object({
  lateCountsAsPresent: z.boolean(),
  excludeExcused: z.boolean(),
  minimumPercentage: z.number().min(0).max(100),
});

export const notificationSettings = z.object({
  emailEnabled: z.boolean(),
  pushEnabled: z.boolean(),
  deadlineReminderHours: z.number().int().min(1).max(168),
  classReminderMinutes: z.number().int().min(5).max(1440),
});

export const securitySettings = z.object({
  sessionDays: z.number().int().min(1).max(90),
  maxFailedLogins: z.number().int().min(3).max(20),
  lockMinutes: z.number().int().min(1).max(1440),
});

export const systemSettingsSchema = z
  .object({
    institution: institutionSettings,
    academic: academicSettings,
    grading: gradingSettings,
    attendance: attendanceSettings,
    notifications: notificationSettings,
    security: securitySettings,
  })
  .partial();
export type SystemSettingsInput = z.infer<typeof systemSettingsSchema>;
export type SystemSettings = Required<{ [K in keyof SystemSettingsInput]: NonNullable<SystemSettingsInput[K]> }>;

export const reportQuery = z.object({
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  courseId: z.uuid().optional(),
  studentId: z.uuid().optional(),
  teacherId: z.uuid().optional(),
});
export type ReportQuery = z.infer<typeof reportQuery>;

export const REPORT_KINDS = ["students", "teachers", "courses", "attendance", "assignments", "grades", "progress"] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];

export const reportExportQuery = reportQuery.extend({
  report: z.enum(REPORT_KINDS),
  format: z.enum(["pdf", "xlsx", "csv"]).default("xlsx"),
});
export type ReportExportQuery = z.infer<typeof reportExportQuery>;

export const searchQuery = z.object({
  q: z.string().trim().min(1).max(120),
  limit: z.coerce.number().int().min(1).max(20).default(6),
});
export type SearchQuery = z.infer<typeof searchQuery>;

export const auditLogQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  action: z.string().trim().max(64).optional(),
  actorId: z.uuid().optional(),
  entityType: z.string().trim().max(48).optional(),
});
export type AuditLogQuery = z.infer<typeof auditLogQuery>;
