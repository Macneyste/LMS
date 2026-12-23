import { describe, expect, it } from "vitest";
import {
  dateKey,
  dayBounds,
  formatDate,
  formatTime,
  greetingFor,
  isoToLocalInput,
  isValidDateKey,
  localInputToIso,
  relativeTime,
  safeTimeZone,
  shiftDateKey,
} from "./dates";

describe("time zones", () => {
  it("falls back to UTC for missing or unknown zones", () => {
    expect(safeTimeZone("Asia/Kolkata")).toBe("Asia/Kolkata");
    expect(safeTimeZone("Mars/Olympus")).toBe("UTC");
    expect(safeTimeZone(null)).toBe("UTC");
  });

  it("formats instants in the user's zone, not the machine's", () => {
    const instant = "2026-10-20T03:30:00.000Z";
    expect(formatTime(instant, "Asia/Kolkata")).toBe("09:00 AM");
    expect(formatDate(instant, "Asia/Kolkata")).toBe("20 Oct 2026");
    expect(dateKey(instant, "America/Los_Angeles")).toBe("2026-10-19");
  });

  it("greets by the hour in the user's zone", () => {
    const now = new Date("2026-10-20T03:30:00.000Z");
    expect(greetingFor("Asia/Kolkata", now)).toBe("Good Morning");
    expect(greetingFor("America/New_York", now)).toBe("Good Evening");
  });
});

describe("datetime-local conversion", () => {
  it("round-trips a value entered in the user's zone", () => {
    const iso = localInputToIso("2026-10-20T09:00", "Asia/Kolkata");
    expect(iso).toBe("2026-10-20T03:30:00.000Z");
    expect(isoToLocalInput(iso, "Asia/Kolkata")).toBe("2026-10-20T09:00");
  });

  it("handles the day clocks change", () => {
    // US daylight saving ends on 1 Nov 2026: 09:00 that morning is EST (UTC−5).
    expect(localInputToIso("2026-11-01T09:00", "America/New_York")).toBe("2026-11-01T14:00:00.000Z");
    // And starts on 8 Mar 2026: 09:00 is EDT (UTC−4).
    expect(localInputToIso("2026-03-08T09:00", "America/New_York")).toBe("2026-03-08T13:00:00.000Z");
  });

  it("rejects malformed input", () => {
    expect(localInputToIso("tomorrow", "UTC")).toBeNull();
    expect(isoToLocalInput(null, "UTC")).toBe("");
  });
});

describe("date keys", () => {
  it("validates yyyy-MM-dd keys", () => {
    expect(isValidDateKey("2026-12-24")).toBe(true);
    expect(isValidDateKey("2026-13-01")).toBe(false);
    expect(isValidDateKey("24/12/2026")).toBe(false);
  });

  it("shifts keys across month and year ends", () => {
    expect(shiftDateKey("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftDateKey("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("bounds a calendar day in the user's zone", () => {
    const { start, end } = dayBounds("2026-12-24", "Asia/Kolkata");
    expect(start.toISOString()).toBe("2026-12-23T18:30:00.000Z");
    expect(end.toISOString()).toBe("2026-12-24T18:30:00.000Z");
  });
});

describe("relativeTime", () => {
  const now = new Date("2026-12-24T12:00:00.000Z");
  it("describes recent moments", () => {
    expect(relativeTime("2026-12-24T11:59:40.000Z", now)).toBe("just now");
    expect(relativeTime("2026-12-24T11:55:00.000Z", now)).toBe("5 minutes ago");
    expect(relativeTime("2026-12-24T09:00:00.000Z", now)).toBe("3 hours ago");
    expect(relativeTime("2026-12-23T12:00:00.000Z", now)).toBe("yesterday");
  });
});
