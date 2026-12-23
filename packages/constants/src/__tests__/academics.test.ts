import { describe, expect, it } from "vitest";
import {
  assignmentScore,
  attendanceRate,
  computeStreak,
  goalProgress,
  gpaLabel,
  gradeLetter,
  percentage,
  pointsFromPercentage,
  weightedGpa,
} from "../academics";

describe("grade letters on the 10-point scale", () => {
  it.each([
    [9.2, "A"],
    [9, "A"],
    [8.8, "A-"],
    [8.5, "A-"],
    [8.1, "B+"],
    [7.4, "B"],
    [6.2, "C"],
    [5, "D"],
    [4.99, "F"],
  ])("%s → %s", (points, letter) => {
    expect(gradeLetter(points)).toBe(letter);
  });
});

describe("GPA", () => {
  it("reproduces the reference 8.6 / 10 from eight equally weighted courses", () => {
    const points = [9.2, 8.1, 8.8, 7.4, 9.0, 8.9, 8.7, 8.7];
    expect(weightedGpa(points.map((p) => ({ points: p, credits: 4 })))).toBe(8.6);
  });

  it("weights by credits", () => {
    expect(weightedGpa([{ points: 10, credits: 3 }, { points: 7, credits: 1 }])).toBe(9.25);
  });

  it("returns null without published grades", () => {
    expect(weightedGpa([])).toBeNull();
    expect(gpaLabel(null)).toBe("No grades yet");
  });

  it("labels 8.6 as Excellent", () => {
    expect(gpaLabel(8.6)).toBe("Excellent");
  });
});

describe("scores and ratios", () => {
  it("handles zero denominators", () => {
    expect(percentage(3, 0)).toBeNull();
    expect(assignmentScore(10, 0)).toBeNull();
    expect(goalProgress(1, 0)).toBe(0);
  });

  it("computes assignment scores and points", () => {
    expect(assignmentScore(46, 50)).toBe(92);
    expect(pointsFromPercentage(92)).toBe(9.2);
  });

  it("caps goal progress at 100", () => {
    expect(goalProgress(72, 100)).toBe(72);
    expect(goalProgress(1, 2)).toBe(50);
    expect(goalProgress(3, 2)).toBe(100);
  });
});

describe("attendance", () => {
  it("23 present of 25 is 92%", () => {
    expect(attendanceRate({ present: 23, late: 0, absent: 2, excused: 0 })).toBe(92);
  });

  it("counts late as attended and drops excused by default", () => {
    expect(attendanceRate({ present: 8, late: 1, absent: 1, excused: 5 })).toBe(90);
  });

  it("can count late as absent and keep excused in the denominator", () => {
    expect(attendanceRate({ present: 8, late: 1, absent: 1, excused: 0 }, { lateCountsAsPresent: false, excludeExcused: false })).toBe(80);
  });

  it("returns null with no eligible sessions", () => {
    expect(attendanceRate({ present: 0, late: 0, absent: 0, excused: 3 })).toBeNull();
  });
});

describe("streaks", () => {
  const days = (start: string, count: number) => {
    const out: string[] = [];
    const d = new Date(`${start}T00:00:00Z`);
    for (let i = 0; i < count; i++) {
      out.push(d.toISOString().slice(0, 10));
      d.setUTCDate(d.getUTCDate() + 1);
    }
    return out;
  };

  it("counts consecutive days ending today", () => {
    const s = computeStreak([...days("2024-09-01", 18), ...days("2024-10-03", 12)], "2024-10-14");
    expect(s).toEqual({ current: 12, longest: 18, lastActivityDate: "2024-10-14" });
  });

  it("keeps the streak alive until the end of the next day", () => {
    expect(computeStreak(days("2024-10-10", 4), "2024-10-14").current).toBe(4);
  });

  it("breaks after a missed day", () => {
    expect(computeStreak(days("2024-10-10", 3), "2024-10-14").current).toBe(0);
  });

  it("handles no activity", () => {
    expect(computeStreak([], "2024-10-14")).toEqual({ current: 0, longest: 0, lastActivityDate: null });
  });

  it("ignores duplicate days", () => {
    expect(computeStreak(["2024-10-14", "2024-10-14", "2024-10-13"], "2024-10-14").current).toBe(2);
  });
});
