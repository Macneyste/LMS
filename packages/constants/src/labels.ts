import type {
  AttendanceStatus,
  CourseStatus,
  EnrollmentStatus,
  LiveClassStatus,
  NotificationType,
  Priority,
  Role,
  SubmissionStatus,
  UserStatus,
} from "./enums";

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: "Administrator",
  TEACHER: "Teacher",
  STUDENT: "Student",
};

export const USER_STATUS_LABELS: Record<UserStatus, string> = {
  INVITED: "Invited",
  ACTIVE: "Active",
  INACTIVE: "Inactive",
  SUSPENDED: "Suspended",
};

export const COURSE_STATUS_LABELS: Record<CourseStatus, string> = {
  DRAFT: "Draft",
  PUBLISHED: "Published",
  ARCHIVED: "Archived",
};

export const ENROLLMENT_STATUS_LABELS: Record<EnrollmentStatus, string> = {
  ACTIVE: "Active",
  COMPLETED: "Completed",
  DROPPED: "Dropped",
};

export const LIVE_CLASS_STATUS_LABELS: Record<LiveClassStatus, string> = {
  SCHEDULED: "Scheduled",
  LIVE: "Live",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export const PRIORITY_LABELS: Record<Priority, string> = {
  LOW: "Low Priority",
  MEDIUM: "Medium Priority",
  HIGH: "High Priority",
};

export const SUBMISSION_STATUS_LABELS: Record<SubmissionStatus, string> = {
  DRAFT: "In progress",
  SUBMITTED: "Submitted",
  RETURNED: "Returned for revision",
  GRADED: "Graded",
};

export const ATTENDANCE_STATUS_LABELS: Record<AttendanceStatus, string> = {
  PRESENT: "Present",
  ABSENT: "Absent",
  LATE: "Late",
  EXCUSED: "Excused",
};

export const NOTIFICATION_TYPE_LABELS: Record<NotificationType, string> = {
  ENROLLMENT: "Course enrollments",
  ASSIGNMENT: "New assignments",
  DEADLINE: "Upcoming deadlines",
  SUBMISSION: "Assignment submissions",
  GRADE: "Published grades",
  FEEDBACK: "Teacher feedback",
  LIVE_CLASS: "Live classes",
  ATTENDANCE: "Attendance updates",
  MESSAGE: "New messages",
  ANNOUNCEMENT: "Announcements",
  STUDY_REMINDER: "Study reminders",
  ACHIEVEMENT: "Achievements",
  SYSTEM: "System notices",
};

/** Where each role lands after signing in. */
export const ROLE_HOME: Record<Role, string> = {
  ADMIN: "/admin/dashboard",
  TEACHER: "/teacher/dashboard",
  STUDENT: "/student/dashboard",
};
