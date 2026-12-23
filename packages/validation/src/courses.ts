import { z } from "zod";
import { COURSE_STATUSES, ENROLLMENT_STATUSES } from "@learnova/constants";
import { isoDate, optionalText, optionalUrl, paginationQuery, tone, trimmed, uuid } from "./common";

const courseCode = z
  .string()
  .trim()
  .toUpperCase()
  .min(2, "Code is required")
  .max(24)
  .regex(/^[A-Z0-9-]+$/, "Letters, numbers and dashes only");

const courseFields = {
  title: trimmed(160, "Title"),
  code: courseCode,
  description: optionalText(5000),
  categoryId: uuid.nullish(),
  thumbnailUrl: optionalUrl,
  color: tone,
  icon: z.string().trim().min(1).max(32),
  startDate: isoDate.nullish(),
  endDate: isoDate.nullish(),
  credits: z.coerce.number().int().min(0).max(30),
};

const datesInOrder = (v: { startDate?: string | null; endDate?: string | null }) =>
  !v.startDate || !v.endDate || v.endDate >= v.startDate;

export const courseSchema = z
  .object({
    ...courseFields,
    color: tone.default("primary"),
    icon: z.string().trim().min(1).max(32).default("book"),
    credits: z.coerce.number().int().min(0).max(30).default(4),
    teacherIds: z.array(uuid).max(10).default([]),
  })
  .refine(datesInOrder, { message: "End date must be after the start date", path: ["endDate"] });
export type CourseInput = z.infer<typeof courseSchema>;

export const courseUpdateSchema = z
  .object(courseFields)
  .partial()
  .refine(datesInOrder, { message: "End date must be after the start date", path: ["endDate"] });
export type CourseUpdateInput = z.infer<typeof courseUpdateSchema>;

export const courseListQuery = paginationQuery.extend({
  status: z.enum(COURSE_STATUSES).optional(),
  categoryId: uuid.optional(),
  teacherId: uuid.optional(),
});
export type CourseListQuery = z.infer<typeof courseListQuery>;

export const courseTeachersSchema = z.object({
  teacherIds: z.array(uuid).max(10),
  primaryTeacherId: uuid.optional(),
});
export type CourseTeachersInput = z.infer<typeof courseTeachersSchema>;

export const publishCourseSchema = z.object({ published: z.boolean().default(true) });

export const categorySchema = z.object({
  name: trimmed(120, "Name"),
  description: optionalText(500),
});
export type CategoryInput = z.infer<typeof categorySchema>;

export const enrollmentCreateSchema = z.object({
  studentId: uuid,
  courseId: uuid,
  academicTermId: uuid.nullish(),
});
export type EnrollmentCreateInput = z.infer<typeof enrollmentCreateSchema>;

export const enrollmentBulkSchema = z.object({
  courseIds: z.array(uuid).min(1, "Choose at least one course").max(20),
  studentIds: z.array(uuid).min(1, "Choose at least one student").max(500),
  academicTermId: uuid.nullish(),
});
export type EnrollmentBulkInput = z.infer<typeof enrollmentBulkSchema>;

/** Status change, or course reassignment when `courseId` is given. */
export const enrollmentUpdateSchema = z
  .object({
    status: z.enum(ENROLLMENT_STATUSES),
    courseId: uuid,
    academicTermId: uuid.nullable(),
  })
  .partial();
export type EnrollmentUpdateInput = z.infer<typeof enrollmentUpdateSchema>;

export const enrollmentListQuery = paginationQuery.extend({
  courseId: uuid.optional(),
  studentId: uuid.optional(),
  status: z.enum(ENROLLMENT_STATUSES).optional(),
});
export type EnrollmentListQuery = z.infer<typeof enrollmentListQuery>;

export const moduleSchema = z.object({
  title: trimmed(160, "Title"),
  description: optionalText(2000),
  published: z.boolean().default(false),
});
export type ModuleInput = z.infer<typeof moduleSchema>;

export const moduleUpdateSchema = z
  .object({
    title: trimmed(160, "Title"),
    description: optionalText(2000),
    published: z.boolean(),
    position: z.number().int().min(1).max(1000),
  })
  .partial();
export type ModuleUpdateInput = z.infer<typeof moduleUpdateSchema>;

export const lessonSchema = z.object({
  title: trimmed(160, "Title"),
  description: optionalText(2000),
  content: optionalText(50_000),
  videoUrl: optionalUrl,
  videoFileId: uuid.nullish(),
  duration: z.coerce.number().int().min(0).max(36_000).default(0),
  published: z.boolean().default(false),
  isRequired: z.boolean().default(true),
  resourceFileIds: z.array(uuid).max(10).default([]),
});
export type LessonInput = z.infer<typeof lessonSchema>;

export const lessonUpdateSchema = z
  .object({
    title: trimmed(160, "Title"),
    description: optionalText(2000),
    content: optionalText(50_000),
    videoUrl: optionalUrl,
    videoFileId: uuid.nullable(),
    duration: z.coerce.number().int().min(0).max(36_000),
    published: z.boolean(),
    isRequired: z.boolean(),
    position: z.number().int().min(1).max(1000),
    moduleId: uuid,
    resourceFileIds: z.array(uuid).max(10),
  })
  .partial();
export type LessonUpdateInput = z.infer<typeof lessonUpdateSchema>;

/** Video player heartbeat. All values are seconds. */
export const lessonProgressSchema = z.object({
  position: z.number().min(0).max(36_000),
  watchedSeconds: z.number().min(0).max(3_600).default(0),
  duration: z.number().min(0).max(36_000).optional(),
  progressPercentage: z.number().int().min(0).max(100).optional(),
});
export type LessonProgressInput = z.infer<typeof lessonProgressSchema>;
