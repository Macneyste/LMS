/**
 * Enumerations mirrored from the Prisma schema (apps/api/prisma/schema.prisma).
 * Keep both in step; the API test suite checks they match.
 */
export const ROLES = ["ADMIN", "TEACHER", "STUDENT"] as const;
export type Role = (typeof ROLES)[number];

export const USER_STATUSES = ["INVITED", "ACTIVE", "INACTIVE", "SUSPENDED"] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const CLIENT_PLATFORMS = ["WEB", "IOS", "ANDROID", "OTHER"] as const;
export type ClientPlatform = (typeof CLIENT_PLATFORMS)[number];

export const COURSE_STATUSES = ["DRAFT", "PUBLISHED", "ARCHIVED"] as const;
export type CourseStatus = (typeof COURSE_STATUSES)[number];

export const ENROLLMENT_STATUSES = ["ACTIVE", "COMPLETED", "DROPPED"] as const;
export type EnrollmentStatus = (typeof ENROLLMENT_STATUSES)[number];

export const LIVE_CLASS_STATUSES = ["SCHEDULED", "LIVE", "COMPLETED", "CANCELLED"] as const;
export type LiveClassStatus = (typeof LIVE_CLASS_STATUSES)[number];

export const RECORDING_STATUSES = ["PROCESSING", "READY", "PUBLISHED", "FAILED"] as const;
export type RecordingStatus = (typeof RECORDING_STATUSES)[number];

export const PRIORITIES = ["LOW", "MEDIUM", "HIGH"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const ASSIGNMENT_STATUSES = ["DRAFT", "PUBLISHED", "CLOSED"] as const;
export type AssignmentStatus = (typeof ASSIGNMENT_STATUSES)[number];

export const SUBMISSION_STATUSES = ["DRAFT", "SUBMITTED", "RETURNED", "GRADED"] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

export const ATTENDANCE_STATUSES = ["PRESENT", "ABSENT", "LATE", "EXCUSED"] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export const STUDY_PLAN_STATUSES = ["PLANNED", "COMPLETED", "SKIPPED"] as const;
export type StudyPlanStatus = (typeof STUDY_PLAN_STATUSES)[number];

export const STUDY_PLAN_KINDS = ["STUDY", "REVISION", "CLASS", "BREAK", "OTHER"] as const;
export type StudyPlanKind = (typeof STUDY_PLAN_KINDS)[number];

export const GOAL_STATUSES = ["ACTIVE", "COMPLETED", "ARCHIVED"] as const;
export type GoalStatus = (typeof GOAL_STATUSES)[number];

export const RESOURCE_TYPES = ["DOCUMENT", "PRESENTATION", "SPREADSHEET", "IMAGE", "VIDEO", "LINK", "OTHER"] as const;
export type ResourceType = (typeof RESOURCE_TYPES)[number];

export const CALENDAR_EVENT_TYPES = ["PERSONAL", "EXAM", "HOLIDAY", "REMINDER", "OTHER"] as const;
export type CalendarEventType = (typeof CALENDAR_EVENT_TYPES)[number];

export const CONVERSATION_TYPES = ["DIRECT", "COURSE"] as const;
export type ConversationType = (typeof CONVERSATION_TYPES)[number];

export const NOTIFICATION_TYPES = [
  "ENROLLMENT",
  "ASSIGNMENT",
  "DEADLINE",
  "SUBMISSION",
  "GRADE",
  "FEEDBACK",
  "LIVE_CLASS",
  "ATTENDANCE",
  "MESSAGE",
  "ANNOUNCEMENT",
  "STUDY_REMINDER",
  "ACHIEVEMENT",
  "SYSTEM",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const ANNOUNCEMENT_AUDIENCES = ["EVERYONE", "STUDENTS", "TEACHERS"] as const;
export type AnnouncementAudience = (typeof ANNOUNCEMENT_AUDIENCES)[number];

export const FILE_PURPOSES = [
  "AVATAR",
  "COURSE_THUMBNAIL",
  "LESSON_VIDEO",
  "LESSON_RESOURCE",
  "ASSIGNMENT_ATTACHMENT",
  "SUBMISSION_ATTACHMENT",
  "MESSAGE_ATTACHMENT",
  "RESOURCE",
  "RECORDING",
  "EXPORT",
] as const;
export type FilePurpose = (typeof FILE_PURPOSES)[number];

export const ACHIEVEMENT_CRITERIA = [
  "STREAK_DAYS",
  "EARLY_CLASSES",
  "EARLY_SUBMISSIONS",
  "CLASSES_ATTENDED",
  "LESSONS_COMPLETED",
  "COURSES_COMPLETED",
  "GOALS_COMPLETED",
  "PERFECT_SCORES",
  "GRADE_AVERAGE",
  "STUDY_PLANS_COMPLETED",
  "MESSAGES_SENT",
  "SUBMISSIONS",
] as const;
export type AchievementCriteria = (typeof ACHIEVEMENT_CRITERIA)[number];
