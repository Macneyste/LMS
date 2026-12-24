import { mobileHref } from "./links";

describe("mobileHref", () => {
  it("opens student screens the app has", () => {
    expect(mobileHref("student", "/assignments/a1")).toBe("/student/assignments/a1");
    expect(mobileHref("student", "/grades")).toBe("/student/grades");
    expect(mobileHref("student", "/lessons/l1")).toBe("/student/lessons/l1");
  });

  it("opens a teacher's live class roster from calendar links", () => {
    expect(mobileHref("teacher", "/live-classes/lc1")).toBe("/teacher/classes/lc1");
    expect(mobileHref("student", "/live-classes/lc1")).toBeNull();
  });

  it("sends submission links to the assignment", () => {
    expect(mobileHref("teacher", "/assignments/a1/submissions")).toBe("/teacher/assignments/a1");
  });

  it("opens conversations for every role", () => {
    expect(mobileHref("student", "/messages/c1")).toBe("/student/messages/c1");
    expect(mobileHref("teacher", "/messages")).toBe("/teacher/messages");
    expect(mobileHref("admin", "/messages/c2")).toBe("/admin/messages/c2");
  });

  it("ignores links with no mobile screen", () => {
    expect(mobileHref("student", "/settings/privacy")).toBeNull();
    expect(mobileHref("admin", "/reports")).toBeNull();
    expect(mobileHref("teacher", "https://example.com")).toBeNull();
    expect(mobileHref("student", null)).toBeNull();
  });
});
