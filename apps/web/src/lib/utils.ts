import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { CourseColor, Priority, Role } from "@/lib/types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** "Prof. Arjun Mehta" → "Prof. Mehta"; other names are returned unchanged. */
export function shortTeacherName(fullName: string | null | undefined) {
  if (!fullName) return "";
  const match = fullName.trim().match(/^(Prof\.|Professor|Dr\.|Mr\.|Ms\.|Mrs\.)\s+(.+)$/i);
  if (!match) return fullName;
  const parts = match[2].trim().split(/\s+/);
  return `${match[1]} ${parts[parts.length - 1]}`;
}

export function firstName(fullName: string | null | undefined) {
  if (!fullName) return "";
  const cleaned = fullName.replace(/^(Prof\.|Professor|Dr\.|Mr\.|Ms\.|Mrs\.)\s+/i, "");
  return cleaned.trim().split(/\s+/)[0] ?? "";
}

export function initials(fullName: string | null | undefined) {
  if (!fullName) return "?";
  const cleaned = fullName.replace(/^(Prof\.|Professor|Dr\.|Mr\.|Ms\.|Mrs\.)\s+/i, "");
  const parts = cleaned.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function roleLabel(role: Role) {
  return { ADMIN: "Administrator", TEACHER: "Teacher", STUDENT: "Student" }[role];
}

export function clampPercent(value: number | null | undefined) {
  if (value == null || Number.isNaN(Number(value))) return 0;
  return Math.max(0, Math.min(100, Math.round(Number(value))));
}

export function percent(part: number, total: number) {
  if (!total) return 0;
  return Math.round((part / total) * 100);
}

export function pluralize(count: number, singular: string, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function formatBytes(bytes: number | null | undefined) {
  if (!bytes) return "";
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(value < 10 && unit > 0 ? 1 : 0)} ${units[unit]}`;
}

/** Tailwind classes for the pastel icon containers used throughout the UI. */
export const toneClasses: Record<
  CourseColor,
  { bg: string; text: string; bar: string; solid: string }
> = {
  purple: { bg: "bg-primary-light", text: "text-primary", bar: "bg-primary", solid: "#6C5CE7" },
  blue: { bg: "bg-info-light", text: "text-info", bar: "bg-info", solid: "#6496F5" },
  orange: { bg: "bg-warning-light", text: "text-warning-600", bar: "bg-warning", solid: "#FFB65C" },
  green: { bg: "bg-success-light", text: "text-success-600", bar: "bg-success", solid: "#65C69A" },
  red: { bg: "bg-danger-light", text: "text-danger", bar: "bg-danger", solid: "#F16B7C" },
};

const apiTones: Record<string, CourseColor> = { primary: "purple", info: "blue", warning: "orange", success: "green", danger: "red" };

/** Accepts both UI tone names and the API colour names. */
export function toneOf(color: string | null | undefined) {
  const key = (color && (apiTones[color] ?? color)) as CourseColor;
  return toneClasses[key in toneClasses ? key : "purple"];
}

export const priorityStyles: Record<Priority, { label: string; text: string; bg: string; bar: string }> = {
  HIGH: { label: "High Priority", text: "text-danger", bg: "bg-danger-light", bar: "bg-danger" },
  MEDIUM: { label: "Medium Priority", text: "text-warning-600", bg: "bg-warning-light", bar: "bg-warning" },
  LOW: { label: "Low Priority", text: "text-success-600", bg: "bg-success-light", bar: "bg-success" },
};

/** Only allow same-origin relative redirects (prevents open redirects). */
export function safeRedirectPath(value: unknown, fallback = "/") {
  if (typeof value !== "string") return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  return value;
}

export function isExternalUrl(value: string | null | undefined) {
  return Boolean(value && /^https?:\/\//i.test(value));
}

/** Link to open a stored file (external URLs and API paths pass straight through). */
export function fileHref(ref: string | null | undefined) {
  if (!ref) return "#";
  if (/^https?:\/\//i.test(ref) || ref.startsWith("/")) return ref;
  return `/api/v1/files/${encodeURIComponent(ref)}/content`;
}

export function priorityStyle(priority: string | null | undefined) {
  return priorityStyles[(priority?.toUpperCase() as Priority) in priorityStyles ? (priority!.toUpperCase() as Priority) : "MEDIUM"];
}

/** "IN_PROGRESS" → "In progress". */
export function humanize(value: string | null | undefined) {
  if (!value) return "";
  const text = value.replace(/_/g, " ").toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}
