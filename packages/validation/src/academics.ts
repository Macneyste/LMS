import { z } from "zod";
import {
  ATTENDANCE_STATUSES,
  CALENDAR_EVENT_TYPES,
  GOAL_STATUSES,
  LIVE_CLASS_STATUSES,
  PRIORITIES,
  RESOURCE_TYPES,
  STUDY_PLAN_KINDS,
  STUDY_PLAN_STATUSES,
  SUBMISSION_STATUSES,
} from "@learnova/constants";
import { dateOrDateTime, fileIds, isoDate, isoDateTime, optionalText, paginationQuery, tone, trimmed, url, uuid } from "./common";

const after = (a?: string | null, b?: string | null) => !a || !b || new Date(b) > new Date(a);

// ---------------------------------------------------------------------------
// Live classes
// ---------------------------------------------------------------------------

export const liveClassSchema = z
  .object({
    courseId: uuid,
    title: trimmed(160, "Title"),
    description: optionalText(2000),
    startTime: isoDateTime,
    endTime: isoDateTime,
    recordingEnabled: z.boolean().default(false),
  })
  .refine((v) => after(v.startTime, v.endTime), { message: "End time must be after the start time", path: ["endTime"] });
export type LiveClassInput = z.infer<typeof liveClassSchema>;

export const liveClassUpdateSchema = z
  .object({
    title: trimmed(160, "Title"),
    description: optionalText(2000),
    startTime: isoDateTime,
    endTime: isoDateTime,
    recordingEnabled: z.boolean(),
    status: z.enum(["SCHEDULED", "CANCELLED"]),
  })
  .partial()
  .refine((v) => after(v.startTime, v.endTime), { message: "End time must be after the start time", path: ["endTime"] });
export type LiveClassUpdateInput = z.infer<typeof liveClassUpdateSchema>;

export const liveClassListQuery = paginationQuery.extend({
  courseId: uuid.optional(),
  status: z.enum(LIVE_CLASS_STATUSES).optional(),
  from: dateOrDateTime.optional(),
  to: dateOrDateTime.optional(),
  scope: z.enum(["upcoming", "past", "today", "all"]).default("all"),
});
export type LiveClassListQuery = z.infer<typeof liveClassListQuery>;

export const recordingSchema = z
  .object({
    title: trimmed(160, "Title").optional(),
    url: url.optional(),
    fileId: uuid.optional(),
    publish: z.boolean().default(true),
  })
  .refine((v) => Boolean(v.url) || Boolean(v.fileId), { message: "Upload the recording or add its link", path: ["fileId"] });
export type RecordingInput = z.infer<typeof recordingSchema>;

// ---------------------------------------------------------------------------
// Assignments, submissions and grades
// ---------------------------------------------------------------------------

export const assignmentSchema = z.object({
  courseId: uuid,
  title: trimmed(160, "Title"),
  description: optionalText(5000),
  instructions: optionalText(20_000),
  priority: z.enum(PRIORITIES).default("MEDIUM"),
  maximumMarks: z.coerce.number().positive("Must be more than 0").max(1000),
  dueDate: isoDateTime,
  allowLateSubmission: z.boolean().default(false),
  publish: z.boolean().default(false),
  attachmentFileIds: fileIds,
});
export type AssignmentInput = z.infer<typeof assignmentSchema>;

export const assignmentUpdateSchema = z
  .object({
    title: trimmed(160, "Title"),
    description: optionalText(5000),
    instructions: optionalText(20_000),
    priority: z.enum(PRIORITIES),
    maximumMarks: z.coerce.number().positive().max(1000),
    dueDate: isoDateTime,
    allowLateSubmission: z.boolean(),
    status: z.enum(["DRAFT", "PUBLISHED", "CLOSED"]),
    attachmentFileIds: z.array(uuid).max(10),
  })
  .partial();
export type AssignmentUpdateInput = z.infer<typeof assignmentUpdateSchema>;

export const assignmentListQuery = paginationQuery.extend({
  courseId: uuid.optional(),
  /** Student tabs. */
  tab: z.enum(["pending", "submitted", "graded"]).optional(),
  status: z.enum(["DRAFT", "PUBLISHED", "CLOSED"]).optional(),
  priority: z.enum(PRIORITIES).optional(),
});
export type AssignmentListQuery = z.infer<typeof assignmentListQuery>;

/** `submit: false` saves a draft. */
export const submitAssignmentSchema = z.object({
  answerText: optionalText(50_000),
  attachmentFileIds: fileIds,
  progressPercentage: z.number().int().min(0).max(100).optional(),
  submit: z.boolean().default(true),
});
export type SubmitAssignmentInput = z.infer<typeof submitAssignmentSchema>;

/** Student draft edit. */
export const submissionUpdateSchema = z.object({
  answerText: optionalText(50_000),
  attachmentFileIds: z.array(uuid).max(10).optional(),
  progressPercentage: z.number().int().min(0).max(100).optional(),
});
export type SubmissionUpdateInput = z.infer<typeof submissionUpdateSchema>;

export const submissionListQuery = paginationQuery.extend({
  status: z.enum(SUBMISSION_STATUSES).optional(),
});

/** Staff review queue across managed courses. */
export const reviewQueueQuery = paginationQuery.extend({
  courseId: uuid.optional(),
  status: z.enum(SUBMISSION_STATUSES).optional(),
});

export const gradeSubmissionSchema = z.object({
  marks: z.coerce.number().min(0, "Marks cannot be negative").max(1000),
  feedback: optionalText(5000),
  publish: z.boolean().default(false),
});
export type GradeSubmissionInput = z.infer<typeof gradeSubmissionSchema>;

export const feedbackSchema = z.object({
  feedback: trimmed(5000, "Feedback"),
  returnForRevision: z.boolean().default(false),
});
export type FeedbackInput = z.infer<typeof feedbackSchema>;

export const gradeCreateSchema = gradeSubmissionSchema.extend({ submissionId: uuid });
export type GradeCreateInput = z.infer<typeof gradeCreateSchema>;

export const gradeUpdateSchema = z.object({
  marks: z.coerce.number().min(0).max(1000).optional(),
  feedback: optionalText(5000),
  reason: optionalText(500),
});
export type GradeUpdateInput = z.infer<typeof gradeUpdateSchema>;

export const gradeListQuery = paginationQuery.extend({
  courseId: uuid.optional(),
  studentId: uuid.optional(),
  assignmentId: uuid.optional(),
  published: z.enum(["true", "false"]).optional(),
});
export type GradeListQuery = z.infer<typeof gradeListQuery>;

// ---------------------------------------------------------------------------
// Attendance
// ---------------------------------------------------------------------------

export const attendanceRecordSchema = z.object({
  studentId: uuid,
  liveClassId: uuid,
  status: z.enum(ATTENDANCE_STATUSES),
  note: optionalText(280),
});
export type AttendanceRecordInput = z.infer<typeof attendanceRecordSchema>;

export const attendanceBulkSchema = z.object({
  liveClassId: uuid,
  records: z
    .array(z.object({ studentId: uuid, status: z.enum(ATTENDANCE_STATUSES), note: optionalText(280) }))
    .min(1, "Mark at least one student")
    .max(1000),
});
export type AttendanceBulkInput = z.infer<typeof attendanceBulkSchema>;

export const attendanceUpdateSchema = z.object({
  status: z.enum(ATTENDANCE_STATUSES),
  note: optionalText(280),
});
export type AttendanceUpdateInput = z.infer<typeof attendanceUpdateSchema>;

export const attendanceListQuery = paginationQuery.extend({
  courseId: uuid.optional(),
  studentId: uuid.optional(),
  liveClassId: uuid.optional(),
  status: z.enum(ATTENDANCE_STATUSES).optional(),
  from: dateOrDateTime.optional(),
  to: dateOrDateTime.optional(),
});
export type AttendanceListQuery = z.infer<typeof attendanceListQuery>;

export const attendanceSummaryQuery = z.object({
  courseId: uuid.optional(),
  studentId: uuid.optional(),
  /** YYYY-MM in the viewer's timezone; defaults to the trailing 30 days. */
  month: z.string().regex(/^\d{4}-\d{2}$/, "Use YYYY-MM").optional(),
});
export type AttendanceSummaryQuery = z.infer<typeof attendanceSummaryQuery>;

// ---------------------------------------------------------------------------
// Study planner and goals
// ---------------------------------------------------------------------------

export const studyPlanSchema = z
  .object({
    title: trimmed(160, "Title"),
    courseId: uuid.nullish(),
    liveClassId: uuid.nullish(),
    kind: z.enum(STUDY_PLAN_KINDS).default("STUDY"),
    notes: optionalText(2000),
    startsAt: isoDateTime,
    endsAt: isoDateTime,
    reminderMinutes: z.coerce.number().int().min(0).max(10_080).nullish(),
  })
  .refine((v) => after(v.startsAt, v.endsAt), { message: "End time must be after the start time", path: ["endsAt"] });
export type StudyPlanInput = z.infer<typeof studyPlanSchema>;

export const studyPlanUpdateSchema = z
  .object({
    title: trimmed(160, "Title"),
    courseId: uuid.nullable(),
    kind: z.enum(STUDY_PLAN_KINDS),
    notes: optionalText(2000),
    startsAt: isoDateTime,
    endsAt: isoDateTime,
    reminderMinutes: z.coerce.number().int().min(0).max(10_080).nullable(),
    status: z.enum(STUDY_PLAN_STATUSES),
  })
  .partial()
  .refine((v) => after(v.startsAt, v.endsAt), { message: "End time must be after the start time", path: ["endsAt"] });
export type StudyPlanUpdateInput = z.infer<typeof studyPlanUpdateSchema>;

export const studyPlanListQuery = z.object({
  from: dateOrDateTime.optional(),
  to: dateOrDateTime.optional(),
  /** A single day (YYYY-MM-DD) in the student's timezone. */
  date: isoDate.optional(),
  status: z.enum(STUDY_PLAN_STATUSES).optional(),
});
export type StudyPlanListQuery = z.infer<typeof studyPlanListQuery>;

export const studyGoalSchema = z.object({
  title: trimmed(160, "Title"),
  description: optionalText(2000),
  courseId: uuid.nullish(),
  unit: z.string().trim().min(1).max(24).default("%"),
  targetValue: z.coerce.number().positive("Must be more than 0").max(1_000_000),
  currentValue: z.coerce.number().min(0).max(1_000_000).default(0),
  targetDate: isoDate.nullish(),
});
export type StudyGoalInput = z.infer<typeof studyGoalSchema>;

export const studyGoalUpdateSchema = z
  .object({
    title: trimmed(160, "Title"),
    description: optionalText(2000),
    courseId: uuid.nullable(),
    unit: z.string().trim().min(1).max(24),
    targetValue: z.coerce.number().positive().max(1_000_000),
    currentValue: z.coerce.number().min(0).max(1_000_000),
    targetDate: isoDate.nullable(),
    status: z.enum(GOAL_STATUSES),
  })
  .partial();
export type StudyGoalUpdateInput = z.infer<typeof studyGoalUpdateSchema>;

// ---------------------------------------------------------------------------
// Calendar and resources
// ---------------------------------------------------------------------------

export const calendarEventSchema = z
  .object({
    title: trimmed(160, "Title"),
    description: optionalText(2000),
    type: z.enum(CALENDAR_EVENT_TYPES).default("PERSONAL"),
    courseId: uuid.nullish(),
    startsAt: isoDateTime,
    endsAt: isoDateTime,
    allDay: z.boolean().default(false),
    location: optionalText(160),
    color: tone.nullish(),
    reminderMinutes: z.coerce.number().int().min(0).max(10_080).nullish(),
  })
  .refine((v) => new Date(v.endsAt) >= new Date(v.startsAt), { message: "End must be after the start", path: ["endsAt"] });
export type CalendarEventInput = z.infer<typeof calendarEventSchema>;

export const calendarEventUpdateSchema = z
  .object({
    title: trimmed(160, "Title"),
    description: optionalText(2000),
    type: z.enum(CALENDAR_EVENT_TYPES),
    startsAt: isoDateTime,
    endsAt: isoDateTime,
    allDay: z.boolean(),
    location: optionalText(160),
    color: tone.nullable(),
    reminderMinutes: z.coerce.number().int().min(0).max(10_080).nullable(),
  })
  .partial();
export type CalendarEventUpdateInput = z.infer<typeof calendarEventUpdateSchema>;

export const calendarQuery = z.object({
  from: dateOrDateTime,
  to: dateOrDateTime,
  courseId: uuid.optional(),
});
export type CalendarQuery = z.infer<typeof calendarQuery>;

export const resourceSchema = z
  .object({
    courseId: uuid.nullish(),
    title: trimmed(160, "Title"),
    description: optionalText(2000),
    type: z.enum(RESOURCE_TYPES).default("DOCUMENT"),
    fileId: uuid.nullish(),
    url: url.nullish(),
  })
  .refine((v) => Boolean(v.fileId) || Boolean(v.url), { message: "Upload a file or add a link", path: ["fileId"] });
export type ResourceInput = z.infer<typeof resourceSchema>;

export const resourceListQuery = paginationQuery.extend({
  courseId: uuid.optional(),
  type: z.enum(RESOURCE_TYPES).optional(),
});
export type ResourceListQuery = z.infer<typeof resourceListQuery>;

export const progressQuery = z.object({
  studentId: uuid.optional(),
  courseId: uuid.optional(),
  months: z.coerce.number().int().min(1).max(24).default(6),
});
export type ProgressQuery = z.infer<typeof progressQuery>;

export { isoDate as dateKey };
