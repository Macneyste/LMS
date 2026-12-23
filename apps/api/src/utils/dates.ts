/**
 * Timezone helpers built on Intl (no extra dependencies). A "day key" is a
 * calendar date written YYYY-MM-DD in a particular timezone.
 */

const partsCache = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string) {
  let f = partsCache.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    partsCache.set(timeZone, f);
  }
  return f;
}

function wallClock(date: Date, timeZone: string) {
  const parts = Object.fromEntries(formatter(timeZone).formatToParts(date).map((p) => [p.type, p.value]));
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

/** Offset of `timeZone` from UTC at `date`, in minutes. */
export function tzOffsetMinutes(date: Date, timeZone: string): number {
  const w = wallClock(date, timeZone);
  const asUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60_000);
}

export function dayKey(date: Date, timeZone: string): string {
  const w = wallClock(date, timeZone);
  return `${w.year}-${String(w.month).padStart(2, "0")}-${String(w.day).padStart(2, "0")}`;
}

export function todayKey(timeZone: string): string {
  return dayKey(new Date(), timeZone);
}

export function addDaysToKey(key: string, days: number): string {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The instant at which wall-clock `time` (HH:mm) on `key` occurs in `timeZone`. */
export function zonedInstant(key: string, time: string, timeZone: string): Date {
  const [h, m] = time.split(":").map(Number);
  const naive = Date.UTC(+key.slice(0, 4), +key.slice(5, 7) - 1, +key.slice(8, 10), h, m || 0);
  // Two passes handle DST transitions correctly.
  let offset = tzOffsetMinutes(new Date(naive), timeZone);
  let instant = naive - offset * 60_000;
  offset = tzOffsetMinutes(new Date(instant), timeZone);
  instant = naive - offset * 60_000;
  return new Date(instant);
}

export function startOfDay(key: string, timeZone: string): Date {
  return zonedInstant(key, "00:00", timeZone);
}

/** [start, end) of the local day containing `date`. */
export function dayRange(key: string, timeZone: string): { start: Date; end: Date } {
  return { start: startOfDay(key, timeZone), end: startOfDay(addDaysToKey(key, 1), timeZone) };
}

/** [start, end) of the local calendar month "YYYY-MM". */
export function monthRange(month: string, timeZone: string): { start: Date; end: Date } {
  const [y, m] = month.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return { start: startOfDay(`${month}-01`, timeZone), end: startOfDay(`${next}-01`, timeZone) };
}

export function monthKey(date: Date, timeZone: string): string {
  return dayKey(date, timeZone).slice(0, 7);
}

/** A date-only database value (stored at UTC midnight) from a day key. */
export function dateFromKey(key: string): Date {
  return new Date(`${key}T00:00:00.000Z`);
}

export function keyFromDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Parse a YYYY-MM-DD or ISO timestamp query value. Date-only values are local days. */
export function parseBoundary(value: string | undefined, timeZone: string, end = false): Date | undefined {
  if (!value) return undefined;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return startOfDay(end ? addDaysToKey(value, 1) : value, timeZone);
  return new Date(value);
}

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function minutesBetween(a: Date, b: Date) {
  return Math.round((b.getTime() - a.getTime()) / 60_000);
}
