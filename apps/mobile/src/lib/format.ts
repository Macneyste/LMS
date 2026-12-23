import { tz } from "@date-fns/tz";
import { addDays, endOfMonth, format, isValid, parseISO, startOfDay, startOfMonth } from "date-fns";
import { colors, tones, type Tone } from "@learnova/design-tokens";

type DateInput = string | number | Date;

const toDate = (v: DateInput) => (v instanceof Date ? v : typeof v === "number" ? new Date(v) : parseISO(v));

export function safeTimeZone(timeZone: string | null | undefined) {
  if (!timeZone) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return timeZone;
  } catch {
    return "UTC";
  }
}

/** Every date is shown in the signed-in user's timezone. */
export function formatInZone(value: DateInput, pattern: string, timeZone: string) {
  const date = toDate(value);
  if (!isValid(date)) return "";
  return format(date, pattern, { in: tz(safeTimeZone(timeZone)) });
}

export const formatTime = (v: DateInput, zone: string) => formatInZone(v, "hh:mm a", zone);
export const formatDate = (v: DateInput, zone: string) => formatInZone(v, "dd MMM yyyy", zone);
export const formatShortDate = (v: DateInput, zone: string) => formatInZone(v, "d MMM", zone);
export const dateKey = (v: DateInput, zone: string) => formatInZone(v, "yyyy-MM-dd", zone);
export const todayKey = (zone: string) => dateKey(new Date(), zone);

/** A wall-clock date and time in the user's zone ("2026-12-24", "09:30") as an ISO instant. */
export function zonedToIso(key: string, time: string, timeZone: string) {
  const [y, mo, d] = key.split("-").map(Number);
  const match = time.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const h = Number(match[1]);
  const mi = Number(match[2]);
  if (h > 23 || mi > 59) return null;
  const zone = tz(safeTimeZone(timeZone));
  const dayStart = startOfDay(new Date(Date.UTC(y, mo - 1, d, 12)), { in: zone });
  const instant = new Date(+dayStart + (h * 60 + mi) * 60_000);
  // Correct for a daylight-saving change earlier that day.
  const actual = Number(formatInZone(instant, "H", timeZone));
  return (actual === h ? instant : new Date(+instant + (h - actual) * 3_600_000)).toISOString();
}

/** First and last day keys of the month containing `key`, plus the instants bounding it. */
export function monthRange(key: string, timeZone: string) {
  const zone = tz(safeTimeZone(timeZone));
  const [y, m] = key.split("-").map(Number);
  const anchor = new Date(Date.UTC(y, m - 1, 15, 12));
  const start = startOfDay(startOfMonth(anchor, { in: zone }), { in: zone });
  const end = startOfDay(addDays(endOfMonth(anchor, { in: zone }), 1, { in: zone }), { in: zone });
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: new Date(+start).toISOString(), to: new Date(+end).toISOString(), days, firstWeekday: new Date(Date.UTC(y, m - 1, 1)).getUTCDay() };
}

export function shiftDateKey(key: string, days: number) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days, 12)).toISOString().slice(0, 10);
}

/** Calendar days from today until a moment, in the user's zone (negative when overdue). */
export function daysUntil(value: DateInput, zone: string) {
  const toUtc = (k: string) => {
    const [y, m, d] = k.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toUtc(dateKey(value, zone)) - toUtc(todayKey(zone))) / 86_400_000);
}

export function dueLabel(value: DateInput, zone: string) {
  const days = daysUntil(value, zone);
  if (days < 0) return `Overdue by ${-days} day${days === -1 ? "" : "s"}`;
  if (days === 0) return `Due today, ${formatTime(value, zone)}`;
  if (days === 1) return "Due tomorrow";
  return `Due in ${days} days`;
}

export function greetingFor(zone: string, now = new Date()) {
  const hour = Number(formatInZone(now, "H", zone));
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  return "Good Evening";
}

export function clampPercent(value: number | null | undefined) {
  if (value == null || Number.isNaN(Number(value))) return 0;
  return Math.max(0, Math.min(100, Math.round(Number(value))));
}

export function initials(name: string | null | undefined) {
  const parts = (name ?? "").replace(/^(Prof\.|Professor|Dr\.|Mr\.|Ms\.|Mrs\.)\s+/i, "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function humanize(value: string | null | undefined) {
  if (!value) return "";
  const text = value.replace(/_/g, " ").toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const aliases: Record<string, Tone> = { purple: "primary", blue: "info", green: "success", orange: "warning", red: "danger" };

/** Course and badge colours arrive as tone names; unknown values fall back to the brand purple. */
export function toneOf(color: string | null | undefined): { fg: string; bg: string } {
  const key = (color && (aliases[color] ?? color)) as Tone;
  return tones[key] ?? tones.primary;
}

export const priorityTone: Record<string, { fg: string; bg: string; label: string }> = {
  HIGH: { ...tones.danger, label: "High" },
  MEDIUM: { ...tones.warning, label: "Medium" },
  LOW: { ...tones.success, label: "Low" },
};

export { colors };
