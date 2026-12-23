import type { Role } from "@learnova/constants";

export type { Role };

/** Pastel tone names used by the UI kit; the API sends primary/info/success/warning/danger. */
export type CourseColor = "purple" | "blue" | "orange" | "green" | "red";

export type Priority = "HIGH" | "MEDIUM" | "LOW";

/** Result shown by <FormMessage> after a form submits. */
export interface ActionState {
  ok: boolean;
  message?: string;
}

/** URL segment for a role: ADMIN → admin. */
export type RoleSegment = "admin" | "teacher" | "student";

export const roleSegment = (role: Role): RoleSegment => role.toLowerCase() as RoleSegment;

export type SnapshotPeriod = "week" | "last-week" | "last-month";

export const snapshotPeriods: { value: SnapshotPeriod; label: string }[] = [
  { value: "week", label: "This Week" },
  { value: "last-week", label: "Last Week" },
  { value: "last-month", label: "Last Month" },
];

export type PerformanceRange = "month" | "quarter" | "year";

export const performanceRanges: { value: PerformanceRange; label: string }[] = [
  { value: "month", label: "Last 6 Months" },
  { value: "quarter", label: "Last 3 Months" },
  { value: "year", label: "This Year" },
];

export const monthsFor: Record<PerformanceRange, number> = { month: 6, quarter: 3, year: 12 };
