import { mobileHref } from "./links";

describe("mobileHref", () => {
  it("opens student screens the app has", () => {
    expect(mobileHref("student", "/assignments/a1")).toBe("/student/assignments/a1");
    expect(mobileHref("student", "/grades")).toBe("/student/grades");
    expect(mobileHref("student", "/lessons/l1")).toBe("/student/lessons/l1");
  });

  it("sends submission links to the assignment", () => {
    expect(mobileHref("teacher", "/assignments/a1/submissions")).toBe("/teacher/assignments/a1");
  });

  it("ignores links with no mobile screen", () => {
    expect(mobileHref("student", "/messages/c1")).toBeNull();
    expect(mobileHref("admin", "/reports")).toBeNull();
    expect(mobileHref("teacher", "https://example.com")).toBeNull();
    expect(mobileHref("student", null)).toBeNull();
  });
});
