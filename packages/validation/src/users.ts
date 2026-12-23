import { z } from "zod";
import { ROLES, USER_STATUSES } from "@learnova/constants";
import { email, isoDate, optionalText, paginationQuery, phone, trimmed, uuid } from "./common";

const person = {
  firstName: trimmed(80, "First name"),
  lastName: trimmed(80, "Last name"),
  email,
  phone,
};

const identifier = z
  .string()
  .trim()
  .toUpperCase()
  .max(32)
  .regex(/^[A-Z0-9-]*$/, "Letters, numbers and dashes only")
  .optional()
  .transform((v) => (v ? v : undefined));

/** Admin-only. The role is chosen by an administrator, never by the user. */
export const createUserSchema = z.object({
  ...person,
  role: z.enum(ROLES),
  sendInvitation: z.boolean().default(true),
});
export type CreateUserInput = z.infer<typeof createUserSchema>;

export const updateUserSchema = z
  .object({ ...person, role: z.enum(ROLES) })
  .partial();
export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export const userStatusSchema = z.object({
  status: z.enum(["ACTIVE", "INACTIVE", "SUSPENDED"]),
  reason: optionalText(240),
});
export type UserStatusInput = z.infer<typeof userStatusSchema>;

export const userListQuery = paginationQuery.extend({
  role: z.enum(ROLES).optional(),
  status: z.enum(USER_STATUSES).optional(),
  courseId: uuid.optional(),
});
export type UserListQuery = z.infer<typeof userListQuery>;

const studentFields = {
  studentNumber: identifier,
  enrollmentDate: isoDate.optional(),
  academicLevel: optionalText(80),
  program: optionalText(120),
};

export const createStudentSchema = z.object({
  ...person,
  ...studentFields,
  courseIds: z.array(uuid).max(20).default([]),
  sendInvitation: z.boolean().default(true),
});
export type CreateStudentInput = z.infer<typeof createStudentSchema>;

export const updateStudentSchema = z.object({ ...person, ...studentFields }).partial();
export type UpdateStudentInput = z.infer<typeof updateStudentSchema>;

const teacherFields = {
  teacherNumber: identifier,
  title: optionalText(24),
  department: optionalText(120),
  specialization: optionalText(160),
  qualification: optionalText(160),
  biography: optionalText(2000),
};

export const createTeacherSchema = z.object({
  ...person,
  ...teacherFields,
  courseIds: z.array(uuid).max(20).default([]),
  sendInvitation: z.boolean().default(true),
});
export type CreateTeacherInput = z.infer<typeof createTeacherSchema>;

export const updateTeacherSchema = z.object({ ...person, ...teacherFields }).partial();
export type UpdateTeacherInput = z.infer<typeof updateTeacherSchema>;

/** Self-service profile edit. Email and role are not editable here. */
export const profileUpdateSchema = z
  .object({
    firstName: trimmed(80, "First name"),
    lastName: trimmed(80, "Last name"),
    phone,
    biography: optionalText(2000),
  })
  .partial();
export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;
