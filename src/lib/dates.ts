import {
  addDays,
  differenceInCalendarDays,
  endOfDay,
  format,
  isValid,
  parseISO,
  startOfDay,
  startOfMonth,
  endOfMonth,
} from "date-fns";
import { tz } from "@date-fns/tz";

/**
 * Every date shown in Learnova is rendered in the signed-in user's timezone
 * (stored in user_settings.timezone), never in the server's timezone.
 */

export type DateInput = string | number | Date;

function toDate(value: DateInput) {
  if (value instanceof Date) return value;
  if (typeof value === "number") return new Date(value);
  return parseISO(value);
}

export function safeTimeZone(timeZone: string | null | undefined) {
  if (!timeZone) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return timeZone;
  } catch {
    return "UTC";
  }
}

export function formatInZone(value: DateInput, pattern: string, timeZone: string) {
  const date = toDate(value);
  if (!isValid(date)) return "";
  return format(date, pattern, { in: tz(safeTimeZone(timeZone)) });
}

/** 09:00 AM */
export const formatTime = (value: DateInput, timeZone: string) =>
  formatInZone(value, "hh:mm a", timeZone);

/** 20 Oct 2024 */
export const formatDate = (value: DateInput, timeZone: string) =>
  formatInZone(value, "dd MMM yyyy", timeZone);

/** 20 Oct */
export const formatShortDate = (value: DateInput, timeZone: string) =>
  formatInZone(value, "d MMM", timeZone);

/** 20 Oct 2024, 09:00 AM */
export const formatDateTime = (value: DateInput, timeZone: string) =>
  formatInZone(value, "dd MMM yyyy, hh:mm a", timeZone);

/** yyyy-MM-dd key of a moment in the user's timezone. */
export const dateKey = (value: DateInput, timeZone: string) =>
  formatInZone(value, "yyyy-MM-dd", timeZone);

export function todayKey(timeZone: string) {
  return dateKey(new Date(), timeZone);
}

/** Start and end (exclusive) instants of a calendar day in the user's timezone. */
export function dayBounds(key: string, timeZone: string) {
  const zone = tz(safeTimeZone(timeZone));
  const [y, m, d] = key.split("-").map(Number);
  const start = startOfDay(new Date(Date.UTC(y, m - 1, d, 12)), { in: zone });
  const end = addDays(start, 1, { in: zone });
  return { start: new Date(+start), end: new Date(+end) };
}

export function monthBounds(key: string, timeZone: string) {
  const zone = tz(safeTimeZone(timeZone));
  const [y, m] = key.split("-").map(Number);
  const anchor = new Date(Date.UTC(y, m - 1, 15, 12));
  const start = startOfMonth(anchor, { in: zone });
  const end = addDays(endOfMonth(anchor, { in: zone }), 1, { in: zone });
  return { start: new Date(+startOfDay(start, { in: zone })), end: new Date(+startOfDay(end, { in: zone })) };
}

export function isValidDateKey(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && isValid(parseISO(value));
}

export function shiftDateKey(key: string, days: number) {
  const [y, m, d] = key.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days, 12));
  return date.toISOString().slice(0, 10);
}

/** Calendar days from today until a date (negative when overdue). */
export function daysUntil(value: DateInput, timeZone: string) {
  const zone = tz(safeTimeZone(timeZone));
  return differenceInCalendarDays(toDate(value), new Date(), { in: zone });
}

export function hourInZone(timeZone: string, now = new Date()) {
  return Number(formatInZone(now, "H", timeZone));
}

export function greetingFor(timeZone: string, now = new Date()) {
  const hour = hourInZone(timeZone, now);
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  return "Good Evening";
}

export function relativeTime(value: DateInput, now = new Date()) {
  const date = toDate(value);
  const seconds = Math.round((now.getTime() - date.getTime()) / 1000);
  const abs = Math.abs(seconds);
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  if (abs < 60) return "just now";
  if (abs < 3600) return rtf.format(-Math.round(seconds / 60), "minute");
  if (abs < 86400) return rtf.format(-Math.round(seconds / 3600), "hour");
  if (abs < 604800) return rtf.format(-Math.round(seconds / 86400), "day");
  return rtf.format(-Math.round(seconds / 604800), "week");
}

/** Converts a `datetime-local` value entered in the user's timezone to ISO. */
export function localInputToIso(value: string, timeZone: string) {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!match) return null;
  const [, y, mo, d, h, mi] = match.map(Number);
  const zone = tz(safeTimeZone(timeZone));
  const dayStart = startOfDay(new Date(Date.UTC(y, mo - 1, d, 12)), { in: zone });
  const instant = new Date(+dayStart + (h * 60 + mi) * 60_000);
  // Correct for DST transitions inside the day.
  const actualHour = Number(formatInZone(instant, "H", timeZone));
  const corrected = actualHour === h ? instant : new Date(+instant + (h - actualHour) * 3_600_000);
  return corrected.toISOString();
}

/** ISO instant → value for an `<input type="datetime-local">` in the user's timezone. */
export function isoToLocalInput(value: DateInput | null | undefined, timeZone: string) {
  if (!value) return "";
  return formatInZone(value, "yyyy-MM-dd'T'HH:mm", timeZone);
}

export { addDays, endOfDay };

/** Calendar days from today (in `timeZone`) until a `yyyy-MM-dd` date key. */
export function daysUntilKey(key: string, timeZone: string) {
  const toUtc = (k: string) => {
    const [y, m, d] = k.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toUtc(key) - toUtc(todayKey(timeZone))) / 86_400_000);
}
