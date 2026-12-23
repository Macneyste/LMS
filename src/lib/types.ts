/**
 * Domain types mirroring the Postgres schema in supabase/migrations.
 * (Run `npx supabase gen types typescript` to generate full database types.)
 */

export type Role = "admin" | "teacher" | "student";
export type AccountStatus = "active" | "inactive";
export type CourseStatus = "draft" | "active" | "archived";
export type EnrollmentStatus = "active" | "completed" | "dropped";
export type ClassStatus = "scheduled" | "live" | "completed" | "cancelled";
export type Priority = "low" | "medium" | "high";
export type SubmissionStatus = "in_progress" | "submitted" | "graded";
export type AttendanceStatus = "present" | "absent" | "late" | "excused";
export type PlanStatus = "planned" | "completed" | "skipped";
export type GoalStatus = "active" | "completed" | "archived";
export type NotificationType =
  | "announcement"
  | "assignment"
  | "grade"
  | "message"
  | "live_class"
  | "achievement"
  | "system";
export type CourseColor = "purple" | "blue" | "orange" | "green" | "red";

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  avatar_url: string | null;
  role: Role;
  status: AccountStatus;
  created_at: string;
  updated_at: string;
}

export interface NotificationPreferences {
  announcements: boolean;
  assignments: boolean;
  grades: boolean;
  messages: boolean;
  live_classes: boolean;
  achievements: boolean;
  email_digest: boolean;
}

export interface PrivacyPreferences {
  show_profile_to_classmates: boolean;
  show_online_status: boolean;
  share_progress_with_teachers: boolean;
}

export interface UserSettings {
  id: string;
  user_id: string;
  notification_preferences: NotificationPreferences;
  privacy_preferences: PrivacyPreferences;
  timezone: string;
  updated_at: string;
}

export interface AppSettings {
  id: boolean;
  institution_name: string;
  academic_term: string;
  support_email: string | null;
  default_timezone: string;
  allow_student_messaging: boolean;
  updated_at: string;
}

export interface Course {
  id: string;
  title: string;
  code: string;
  description: string;
  thumbnail_url: string | null;
  color: CourseColor;
  icon: string;
  status: CourseStatus;
  created_at: string;
  updated_at: string;
}

export interface CourseTeacher {
  id: string;
  course_id: string;
  teacher_id: string;
  assigned_at: string;
}

export interface Enrollment {
  id: string;
  student_id: string;
  course_id: string;
  enrollment_date: string;
  status: EnrollmentStatus;
  completed_at: string | null;
  created_at: string;
}

export interface Module {
  id: string;
  course_id: string;
  title: string;
  description: string;
  position: number;
  created_at: string;
}

export interface Lesson {
  id: string;
  module_id: string;
  title: string;
  content: string;
  video_url: string | null;
  duration: number;
  position: number;
  created_at: string;
}

export interface LessonProgress {
  id: string;
  student_id: string;
  lesson_id: string;
  progress_percentage: number;
  completed: boolean;
  last_position: number;
  started_at: string;
  completed_at: string | null;
  updated_at: string;
}

export interface LiveClass {
  id: string;
  course_id: string;
  teacher_id: string | null;
  title: string;
  description: string;
  meeting_url: string | null;
  recording_url: string | null;
  start_time: string;
  end_time: string;
  status: ClassStatus;
  created_at: string;
}

export interface Assignment {
  id: string;
  course_id: string;
  teacher_id: string | null;
  title: string;
  description: string;
  attachment_url: string | null;
  due_date: string;
  priority: Priority;
  total_marks: number;
  created_at: string;
  updated_at: string;
}

export interface Submission {
  id: string;
  assignment_id: string;
  student_id: string;
  submission_text: string;
  file_url: string | null;
  progress_percentage: number;
  submitted_at: string | null;
  status: SubmissionStatus;
  created_at: string;
  updated_at: string;
}

export interface Grade {
  id: string;
  submission_id: string;
  student_id: string;
  teacher_id: string | null;
  course_id: string;
  marks: number;
  grade: string | null;
  feedback: string;
  graded_at: string;
}

export interface Attendance {
  id: string;
  student_id: string;
  course_id: string;
  class_id: string | null;
  status: AttendanceStatus;
  attendance_date: string;
  recorded_by: string | null;
  created_at: string;
}

export interface StudyPlan {
  id: string;
  student_id: string;
  course_id: string | null;
  title: string;
  notes: string;
  start_time: string;
  end_time: string;
  status: PlanStatus;
  created_at: string;
}

export interface StudyGoal {
  id: string;
  student_id: string;
  title: string;
  unit: string;
  target_value: number;
  current_value: number;
  target_date: string;
  status: GoalStatus;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface StudyStreak {
  id: string;
  student_id: string;
  current_streak: number;
  longest_streak: number;
  last_activity_date: string | null;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  icon_url: string;
  badge_color: string;
  criteria: { type: string; threshold: number };
  position: number;
}

export interface AchievementProgress {
  achievement_id: string;
  current_value: number;
  threshold: number;
  earned: boolean;
  earned_at: string | null;
}

export interface Resource {
  id: string;
  course_id: string;
  uploaded_by: string | null;
  title: string;
  description: string;
  file_url: string;
  file_type: string;
  file_size: number | null;
  created_at: string;
}

export interface Message {
  id: string;
  sender_id: string;
  receiver_id: string;
  message: string;
  attachment_url: string | null;
  is_read: boolean;
  created_at: string;
}

export interface AppNotification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: NotificationType;
  link: string | null;
  is_read: boolean;
  created_at: string;
}

export interface Announcement {
  id: string;
  course_id: string | null;
  author_id: string | null;
  title: string;
  content: string;
  created_at: string;
}

/* ----- Analytics function rows ----- */

export interface CourseProgressRow {
  student_id: string;
  course_id: string;
  enrollment_status: EnrollmentStatus;
  total_lessons: number;
  completed_lessons: number;
  in_progress_lessons: number;
  progress: number;
  last_activity: string | null;
}

export interface LearningSnapshot {
  total_lessons: number;
  completed: number;
  in_progress: number;
  not_started: number;
}

export interface AttendanceSummary {
  present: number;
  absent: number;
  late: number;
  excused: number;
  total: number;
  rate: number;
}

export interface GradeSummaryRow {
  student_id: string;
  course_id: string;
  graded_count: number;
  average_percent: number;
  grade_points: number;
  letter: string;
}

export interface PerformancePoint {
  bucket_end: string;
  average: number | null;
  graded_count: number;
}

export interface CourseOverviewRow {
  course_id: string;
  enrolled_students: number;
  average_progress: number;
  completed_students: number;
}

/** Result shape returned by every server action. */
export interface ActionState {
  ok: boolean;
  message?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  redirectTo?: string;
}
