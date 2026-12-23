import { clampPercent, daysUntil, dueLabel, initials, monthRange, shiftDateKey, toneOf, zonedToIso } from "./format";

describe("zonedToIso", () => {
  it("reads a wall-clock time in the user's zone", () => {
    expect(zonedToIso("2026-12-24", "09:00", "Asia/Kolkata")).toBe("2026-12-24T03:30:00.000Z");
    expect(zonedToIso("2026-12-24", "16:30", "UTC")).toBe("2026-12-24T16:30:00.000Z");
  });

  it("handles daylight saving changes", () => {
    expect(zonedToIso("2026-11-01", "09:00", "America/New_York")).toBe("2026-11-01T14:00:00.000Z");
    expect(zonedToIso("2026-03-08", "09:00", "America/New_York")).toBe("2026-03-08T13:00:00.000Z");
  });

  it("rejects malformed times", () => {
    expect(zonedToIso("2026-12-24", "9am", "UTC")).toBeNull();
    expect(zonedToIso("2026-12-24", "25:00", "UTC")).toBeNull();
  });
});

describe("monthRange", () => {
  it("covers the whole month in the user's zone", () => {
    const r = monthRange("2026-02-10", "Asia/Kolkata");
    expect(r.from).toBe("2026-01-31T18:30:00.000Z");
    expect(r.to).toBe("2026-02-28T18:30:00.000Z");
    expect(r.days).toBe(28);
    expect(r.firstWeekday).toBe(0); // 1 Feb 2026 is a Sunday
  });
});

describe("due dates", () => {
  beforeAll(() => {
    jest.useFakeTimers({ now: new Date("2026-12-24T06:00:00.000Z") });
  });
  afterAll(() => {
    jest.useRealTimers();
  });

  it("counts calendar days in the user's zone", () => {
    expect(daysUntil("2026-12-25T10:00:00.000Z", "UTC")).toBe(1);
    expect(daysUntil("2026-12-24T20:00:00.000Z", "Asia/Kolkata")).toBe(1);
  });

  it("labels deadlines", () => {
    expect(dueLabel("2026-12-22T10:00:00.000Z", "UTC")).toBe("Overdue by 2 days");
    expect(dueLabel("2026-12-23T10:00:00.000Z", "UTC")).toBe("Overdue by 1 day");
    expect(dueLabel("2026-12-24T17:00:00.000Z", "UTC")).toBe("Due today, 05:00 PM");
    expect(dueLabel("2026-12-25T10:00:00.000Z", "UTC")).toBe("Due tomorrow");
    expect(dueLabel("2026-12-30T10:00:00.000Z", "UTC")).toBe("Due in 6 days");
  });
});

describe("display helpers", () => {
  it("shifts date keys across years", () => {
    expect(shiftDateKey("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("clamps percentages", () => {
    expect(clampPercent(104)).toBe(100);
    expect(clampPercent(null)).toBe(0);
  });

  it("builds initials without titles", () => {
    expect(initials("Prof. Arjun Mehta")).toBe("AM");
    expect(initials(null)).toBe("?");
  });

  it("maps colour names onto tones", () => {
    expect(toneOf("info").fg).toBe("#6496f5");
    expect(toneOf("blue").fg).toBe("#6496f5");
    expect(toneOf("nope").fg).toBe("#6c5ce7");
  });
});
