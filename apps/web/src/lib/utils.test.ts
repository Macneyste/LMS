import { describe, expect, it } from "vitest";
import {
  clampPercent,
  fileHref,
  firstName,
  formatBytes,
  humanize,
  initials,
  percent,
  pluralize,
  priorityStyle,
  safeRedirectPath,
  shortTeacherName,
  toneOf,
} from "./utils";

describe("names", () => {
  it("shortens titled teacher names to title and surname", () => {
    expect(shortTeacherName("Prof. Arjun Mehta")).toBe("Prof. Mehta");
    expect(shortTeacherName("Dr. Kavya Iyer")).toBe("Dr. Iyer");
    expect(shortTeacherName("Ananya Sharma")).toBe("Ananya Sharma");
    expect(shortTeacherName(null)).toBe("");
  });

  it("takes the first name without a title", () => {
    expect(firstName("Prof. Arjun Mehta")).toBe("Arjun");
    expect(firstName("  Ananya Sharma ")).toBe("Ananya");
    expect(firstName(undefined)).toBe("");
  });

  it("builds initials from the first and last names", () => {
    expect(initials("Ananya Sharma")).toBe("AS");
    expect(initials("Prof. Arjun Kumar Mehta")).toBe("AM");
    expect(initials("Priya")).toBe("PR");
    expect(initials("")).toBe("?");
  });
});

describe("numbers", () => {
  it("clamps percentages to 0–100 and rounds them", () => {
    expect(clampPercent(72.4)).toBe(72);
    expect(clampPercent(140)).toBe(100);
    expect(clampPercent(-5)).toBe(0);
    expect(clampPercent(null)).toBe(0);
    expect(clampPercent(Number.NaN)).toBe(0);
  });

  it("returns 0% for an empty total", () => {
    expect(percent(3, 4)).toBe(75);
    expect(percent(1, 0)).toBe(0);
  });

  it("pluralizes counts", () => {
    expect(pluralize(1, "course")).toBe("1 course");
    expect(pluralize(3, "course")).toBe("3 courses");
    expect(pluralize(2, "child", "children")).toBe("2 children");
  });

  it("formats file sizes", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(25 * 1024 * 1024)).toBe("25 MB");
    expect(formatBytes(0)).toBe("");
  });
});

describe("safeRedirectPath", () => {
  it("allows same-origin paths", () => {
    expect(safeRedirectPath("/student/grades")).toBe("/student/grades");
  });

  it("rejects absolute and protocol-relative URLs", () => {
    expect(safeRedirectPath("https://evil.example")).toBe("/");
    expect(safeRedirectPath("//evil.example")).toBe("/");
    expect(safeRedirectPath("/\\evil.example")).toBe("/");
    expect(safeRedirectPath("javascript:alert(1)", "/login")).toBe("/login");
    expect(safeRedirectPath(undefined, "/login")).toBe("/login");
  });
});

describe("display helpers", () => {
  it("links stored files through the API and leaves URLs alone", () => {
    expect(fileHref("abc 1")).toBe("/api/v1/files/abc%201/content");
    expect(fileHref("https://cdn.example/a.pdf")).toBe("https://cdn.example/a.pdf");
    expect(fileHref("/static/a.png")).toBe("/static/a.png");
    expect(fileHref(null)).toBe("#");
  });

  it("maps API colour names onto UI tones", () => {
    expect(toneOf("info").bar).toBe("bg-info");
    expect(toneOf("green").bar).toBe("bg-success");
    expect(toneOf("unknown").bar).toBe("bg-primary");
    expect(toneOf(null).bar).toBe("bg-primary");
  });

  it("falls back to medium priority", () => {
    expect(priorityStyle("high").label).toBe("High Priority");
    expect(priorityStyle(undefined).label).toBe("Medium Priority");
  });

  it("humanizes enum values", () => {
    expect(humanize("IN_PROGRESS")).toBe("In progress");
    expect(humanize("")).toBe("");
  });
});
