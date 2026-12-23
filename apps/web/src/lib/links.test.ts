import { describe, expect, it } from "vitest";
import { roleHref } from "@/components/layout/shell-context";
import { toSuggestions, type SearchResult } from "./search";

describe("roleHref", () => {
  it("puts API links under the signed-in role", () => {
    expect(roleHref("student", "/assignments/a1")).toBe("/student/assignments/a1");
    expect(roleHref("teacher", "courses/c1")).toBe("/teacher/courses/c1");
  });

  it("sends submission links to the assignment page", () => {
    expect(roleHref("teacher", "/assignments/a1/submissions")).toBe("/teacher/assignments/a1");
  });

  it("keeps links that already have the role or are external", () => {
    expect(roleHref("admin", "/admin/reports")).toBe("/admin/reports");
    expect(roleHref("student", "https://meet.example/room")).toBe("https://meet.example/room");
    expect(roleHref("student", null)).toBeNull();
  });
});

describe("toSuggestions", () => {
  const result = {
    courses: [{ id: "c1", title: "Data Structures", code: "CS201" }],
    assignments: [{ id: "a1", title: "Linked lists", course: { title: "Data Structures" } }],
    resources: [{ id: "r1", title: "Trees & graphs", type: "PDF" }],
    people: [
      { id: "s1", fullName: "Ananya Sharma", role: "STUDENT" },
      { id: "t1", fullName: "Prof. Arjun Mehta", role: "TEACHER" },
    ],
  } as unknown as SearchResult;

  it("links results to the student's own pages", () => {
    const links = toSuggestions(result, "student").map((s) => s.href);
    expect(links).toEqual([
      "/student/courses/c1",
      "/student/assignments/a1",
      "/student/resources?q=Trees%20%26%20graphs",
      "/student/messages?to=s1",
      "/student/messages?to=t1",
    ]);
  });

  it("opens people's profiles for staff", () => {
    const admin = toSuggestions(result, "admin").filter((s) => s.type === "person").map((s) => s.href);
    expect(admin).toEqual(["/admin/students/s1", "/admin/teachers/t1"]);
    const teacher = toSuggestions(result, "teacher").filter((s) => s.type === "person").map((s) => s.href);
    expect(teacher).toEqual(["/teacher/students/s1", "/teacher/messages?to=t1"]);
  });
});
