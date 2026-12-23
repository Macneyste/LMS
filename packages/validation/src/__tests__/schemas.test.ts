import { describe, expect, it } from "vitest";
import {
  activateAccountSchema,
  assignmentSchema,
  changePasswordSchema,
  createUserSchema,
  enrollmentBulkSchema,
  loginSchema,
  messageSchema,
  resetPasswordSchema,
  studyPlanSchema,
  updateStudentSchema,
  userSettingsSchema,
} from "../index";

const token = "t".repeat(40);

describe("auth schemas", () => {
  it("normalises the login email", () => {
    const v = loginSchema.parse({ email: "  Ananya.Sharma@Learnova.EDU ", password: "x" });
    expect(v.email).toBe("ananya.sharma@learnova.edu");
  });

  it("requires matching passwords on activation", () => {
    const r = activateAccountSchema.safeParse({ token, password: "Learnova@123", confirmPassword: "Learnova@124" });
    expect(r.success).toBe(false);
  });

  it("enforces password strength", () => {
    expect(activateAccountSchema.safeParse({ token, password: "short1", confirmPassword: "short1" }).success).toBe(false);
    expect(activateAccountSchema.safeParse({ token, password: "onlyletterslong", confirmPassword: "onlyletterslong" }).success).toBe(false);
    expect(activateAccountSchema.safeParse({ token, password: "Learnova@123", confirmPassword: "Learnova@123" }).success).toBe(true);
  });

  it("accepts a reset by link token or by email and code", () => {
    expect(resetPasswordSchema.safeParse({ token, password: "NewPassword1", confirmPassword: "NewPassword1" }).success).toBe(true);
    expect(
      resetPasswordSchema.safeParse({ email: "a@b.co", code: "123456", password: "NewPassword1", confirmPassword: "NewPassword1" }).success,
    ).toBe(true);
    expect(resetPasswordSchema.safeParse({ email: "a@b.co", password: "NewPassword1", confirmPassword: "NewPassword1" }).success).toBe(false);
  });

  it("rejects reusing the current password", () => {
    const r = changePasswordSchema.safeParse({ currentPassword: "Learnova@123", password: "Learnova@123", confirmPassword: "Learnova@123" });
    expect(r.success).toBe(false);
  });
});

describe("user schemas", () => {
  it("only accepts known roles", () => {
    expect(createUserSchema.safeParse({ firstName: "A", lastName: "B", email: "a@b.co", role: "SUPERUSER" }).success).toBe(false);
  });

  it("drops a role sent to a student update", () => {
    const v = updateStudentSchema.parse({ firstName: "Ana", role: "ADMIN" });
    expect("role" in v).toBe(false);
  });

  it("treats an empty phone as no phone", () => {
    expect(updateStudentSchema.parse({ phone: "" }).phone).toBeNull();
    expect(updateStudentSchema.safeParse({ phone: "abc" }).success).toBe(false);
  });
});

describe("academic schemas", () => {
  const base = {
    courseId: "0190f5d2-6b2a-7c3e-8a1b-2c3d4e5f6a7b",
    title: "DSA Module 3",
    maximumMarks: 100,
    dueDate: "2024-10-18T23:59:00+05:30",
  };

  it("requires a positive maximum mark and an offset timestamp", () => {
    expect(assignmentSchema.safeParse(base).success).toBe(true);
    expect(assignmentSchema.safeParse({ ...base, maximumMarks: 0 }).success).toBe(false);
    expect(assignmentSchema.safeParse({ ...base, dueDate: "2024-10-18 23:59" }).success).toBe(false);
  });

  it("study plans must end after they start", () => {
    const r = studyPlanSchema.safeParse({ title: "DS", startsAt: "2024-10-14T10:00:00+05:30", endsAt: "2024-10-14T09:00:00+05:30" });
    expect(r.success).toBe(false);
  });

  it("bulk enrollment needs students and courses", () => {
    expect(enrollmentBulkSchema.safeParse({ courseIds: [], studentIds: [] }).success).toBe(false);
  });

  it("messages need text or an attachment", () => {
    expect(messageSchema.safeParse({ body: "   " }).success).toBe(false);
    expect(messageSchema.safeParse({ body: "Hello" }).success).toBe(true);
  });

  it("rejects unknown timezones", () => {
    expect(userSettingsSchema.safeParse({ timezone: "Asia/Kolkata" }).success).toBe(true);
    expect(userSettingsSchema.safeParse({ timezone: "Mars/Olympus" }).success).toBe(false);
  });
});
