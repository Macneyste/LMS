/**
 * Response types of the Learnova REST API (`/api/v1`). Dates arrive as ISO
 * strings. These mirror the serializers in apps/api/src/controllers.
 */
import type {
  AttendanceStatus,
  CourseStatus,
  EnrollmentStatus,
  LiveClassStatus,
  NotificationType,
  Priority,
  Role,
  StudyPlanKind,
  StudyPlanStatus,
  SubmissionStatus,
  UserStatus,
} from "@learnova/constants";

export type {
  AttendanceStatus,
  CourseStatus,
  EnrollmentStatus,
  LiveClassStatus,
  NotificationType,
  Priority,
  Role,
  StudyPlanKind,
  StudyPlanStatus,
  SubmissionStatus,
  UserStatus,
};

export type ISODate = string;
export type Tone = "primary" | "info" | "success" | "warning" | "danger";

// ---------------------------------------------------------------------------
// Envelope
// ---------------------------------------------------------------------------

export interface ApiSuccess<T> {
  data: T;
}

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  unread?: number;
}

export interface Page<T> {
  data: T[];
  meta: PageMeta;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: { fields?: Record<string, string> } & Record<string, unknown>;
    requestId?: string;
  };
}

// ---------------------------------------------------------------------------
// People
// ---------------------------------------------------------------------------

export interface CourseCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  _count?: { courses: number };
}

export interface AuditLogEntry {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  actor: UserSummary | null;
}

export interface UserSummary {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
  displayName: string;
  email?: string;
  avatarUrl: string | null;
  role: Role;
}

export interface Me {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  fullName: string;
  phone: string | null;
  avatarUrl: string | null;
  role: Role;
  status: UserStatus;
  emailVerified: boolean;
  lastLoginAt: ISODate | null;
  createdAt: ISODate;
  timezone: string;
  locale: string;
  studentProfile: { studentNumber: string; academicLevel: string | null; program: string | null; enrollmentDate: string } | null;
  teacherProfile: { teacherNumber: string; title: string | null; department: string | null; specialization: string | null; qualification: string | null; biography: string | null } | null;
  adminProfile: { adminNumber: string; jobTitle: string | null; department: string | null } | null;
}

export interface WebSession {
  user: Me;
  csrfToken: string;
  accessTokenExpiresAt: ISODate;
}

export interface MobileSession {
  user?: Me;
  accessToken: string;
  accessTokenExpiresAt: ISODate;
  refreshToken: string;
  refreshTokenExpiresAt: ISODate;
}

export interface ManagedUser extends UserSummary {
  status: UserStatus;
  phone: string | null;
  lastLoginAt: ISODate | null;
  createdAt: ISODate;
  /** Student, teacher or admin number. */
  identifier?: string | null;
}

// ---------------------------------------------------------------------------
// Courses and content
// ---------------------------------------------------------------------------

export interface CourseRef {
  id: string;
  title: string;
  code: string;
  color: Tone | string;
  icon: string;
}

export interface Course extends CourseRef {
  description: string | null;
  thumbnailUrl: string | null;
  status: CourseStatus;
  credits: number;
  startDate: string | null;
  endDate: string | null;
  categoryId: string | null;
  category: { id: string; name: string } | null;
  teachers: (UserSummary & { isPrimary: boolean })[];
  teacherName: string | null;
  studentCount: number;
  /** Student view */
  progress?: number;
  completedLessons?: number;
  totalLessons?: number;
  lastLessonId?: string | null;
  enrollment?: { status: EnrollmentStatus; enrolledAt: ISODate; completedAt: ISODate | null } | null;
  /** Staff view */
  moduleCount?: number;
  averageProgress?: number;
}

export interface LessonSummary {
  id: string;
  title: string;
  description?: string | null;
  /** Seconds. */
  duration: number;
  position: number;
  published: boolean;
  isRequired: boolean;
  videoUrl?: string | null;
  videoFileId?: string | null;
  progress?: { progressPercentage: number; completed: boolean; lastPosition: number; updatedAt: ISODate } | null;
  completions?: number;
}

export interface CourseModule {
  id: string;
  courseId: string;
  title: string;
  description: string | null;
  position: number;
  published: boolean;
  lessons: LessonSummary[];
}

export interface CourseDetail extends Omit<Course, "progress"> {
  counts: { students: number; assignments: number; liveClasses: number; resources: number };
  modules: CourseModule[];
  /** Student view: the student's progress record for this course. */
  progress?: { progressPercentage: number; completedLessons: number; totalLessons: number; lastLessonId: string | null } | null;
}

export interface LessonDetail extends LessonSummary {
  content: string | null;
  videoSource: string | null;
  module: { id: string; title: string; position: number; course: CourseRef };
  resources: { id: string; title: string; type: string; url: string | null; file: { id: string; originalName: string; mimeType: string; size: number } | null }[];
  previous: { id: string; title: string } | null;
  next: { id: string; title: string } | null;
}

export interface Enrollment {
  id: string;
  status: EnrollmentStatus;
  enrolledAt: ISODate;
  completedAt: ISODate | null;
  droppedAt: ISODate | null;
  student: UserSummary & { studentNumber: string | null };
  course: CourseRef & { status: CourseStatus };
  academicTerm: { id: string; name: string } | null;
  enrolledBy: string | null;
  progress: number;
}

// ---------------------------------------------------------------------------
// Live classes
// ---------------------------------------------------------------------------

export interface LiveClass {
  id: string;
  title: string;
  description: string | null;
  startTime: ISODate;
  endTime: ISODate;
  status: LiveClassStatus;
  recordingEnabled: boolean;
  startedAt: ISODate | null;
  endedAt: ISODate | null;
  course: CourseRef;
  teacher: UserSummary;
  teacherName: string;
  recordingCount: number;
  participantCount: number;
  /** Attendance records taken for the class. */
  attendanceCount: number;
  isHost: boolean;
  canStart: boolean;
  canJoin: boolean;
  attendance?: AttendanceStatus | null;
  videoAvailable?: boolean;
  recordings?: { id: string; title: string; status: string; durationSeconds: number; publishedAt: ISODate | null; playbackUrl: string | null }[];
}

export interface JoinGrant {
  url: string;
  token: string;
  roomName: string;
  identity: string;
  canPublish: boolean;
  isHost: boolean;
  expiresInSeconds: number;
}

// ---------------------------------------------------------------------------
// Assignments and grades
// ---------------------------------------------------------------------------

export interface FileRef {
  id: string;
  originalName: string;
  mimeType: string;
  size: number;
  url: string;
}

export interface GradeView {
  id?: string;
  marks: number;
  percentage: number;
  gradeLetter: string;
  gradePoints: number;
  feedback: string | null;
  publishedAt: ISODate | null;
}

export interface Submission {
  id: string;
  assignmentId: string;
  studentId: string;
  answerText: string | null;
  progressPercentage: number;
  status: SubmissionStatus;
  attemptNumber: number;
  isLate: boolean;
  submittedAt: ISODate | null;
  returnedAt: ISODate | null;
  returnNote: string | null;
  grade: GradeView | null;
  attachments?: FileRef[];
}

export interface Assignment {
  id: string;
  courseId: string;
  title: string;
  description: string | null;
  instructions: string | null;
  priority: Priority;
  maximumMarks: number;
  dueDate: ISODate;
  allowLateSubmission: boolean;
  status: "DRAFT" | "PUBLISHED" | "CLOSED";
  publishedAt: ISODate | null;
  course: CourseRef;
  teacher: UserSummary;
  teacherName: string;
  overdue: boolean;
  submission?: Submission | null;
  stats?: { students: number; submitted: number; graded: number; returned?: number; drafts?: number };
  attachments?: FileRef[];
  canSubmit?: boolean;
}

export interface SubmissionRow {
  student: UserSummary & { studentNumber: string | null };
  submission: { id: string; status: SubmissionStatus; submittedAt: ISODate | null; isLate: boolean; attemptNumber: number; attachments: number } | null;
  grade: { id: string; marks: number; percentage: number; gradeLetter: string; publishedAt: ISODate | null } | null;
  state: SubmissionStatus | "MISSING" | "NOT_SUBMITTED";
}

export interface ReviewItem {
  id: string;
  status: SubmissionStatus;
  submittedAt: ISODate | null;
  isLate: boolean;
  attemptNumber: number;
  student: UserSummary;
  assignment: { id: string; title: string; maximumMarks: number; dueDate: ISODate };
  course: CourseRef;
}

export interface GradeRow extends GradeView {
  id: string;
  submissionId: string;
  submittedAt: ISODate | null;
  isLate: boolean;
  gradedAt: ISODate;
  student: UserSummary;
  assignment: { id: string; title: string; maximumMarks: number; dueDate: ISODate };
  course: CourseRef;
}

export interface CourseGrade {
  courseId: string;
  title: string;
  code: string;
  color: string;
  icon: string;
  credits: number;
  gradedCount: number;
  averagePercentage: number | null;
  gradePoints: number | null;
  gradeLetter: string | null;
}

export interface GpaSummary {
  gpa: number | null;
  scale: number;
  label: string;
  courses: CourseGrade[];
}

// ---------------------------------------------------------------------------
// Attendance, progress, planner, achievements
// ---------------------------------------------------------------------------

export interface AttendanceCounts {
  present: number;
  late: number;
  absent: number;
  excused: number;
  total: number;
}

export interface AttendanceSummary extends AttendanceCounts {
  attended: number;
  rate: number | null;
  minimumPercentage: number;
  courses: ({ course: CourseRef; rate: number | null } & AttendanceCounts)[];
  trend: ({ date: string; rate: number | null } & Omit<AttendanceCounts, "total">)[];
}

export interface AttendanceRecord {
  id: string;
  status: AttendanceStatus;
  note: string | null;
  recordedAt: ISODate;
  student: UserSummary & { studentNumber: string | null };
  liveClass: { id: string; title: string; startTime: ISODate; endTime: ISODate };
  course: CourseRef;
  recordedBy: string | null;
}

export interface OverallProgress {
  overall: number;
  completed: number;
  inProgress: number;
  notStarted: number;
  totalLessons: number;
  completedLessons: number;
  inProgressLessons: number;
}

export interface Streak {
  currentStreak: number;
  longestStreak: number;
  lastActivityDate: string | null;
  activeToday: boolean;
  days?: { date: string; count: number; minutes: number }[];
}

export interface PerformancePoint {
  month: string;
  label: string;
  score: number | null;
  count: number;
}

export interface CourseProgress {
  courseId: string;
  title: string;
  code: string;
  color: string;
  icon: string;
  teacherName: string | null;
  enrollmentStatus: EnrollmentStatus;
  progress: number;
  completedLessons: number;
  inProgressLessons: number;
  totalLessons: number;
  lastLessonId: string | null;
  lastActivityAt: ISODate | null;
}

export interface StudyPlan {
  id: string;
  source: "plan" | "liveClass";
  title: string;
  kind: StudyPlanKind;
  status: StudyPlanStatus;
  startsAt: ISODate;
  endsAt: ISODate;
  notes: string | null;
  reminderMinutes: number | null;
  courseId: string | null;
  liveClassId: string | null;
  course: CourseRef | null;
  completedAt: ISODate | null;
}

export interface EarnedBadge {
  id: string;
  key: string;
  title: string;
  description: string;
  icon: string;
  color: string;
}

export interface StudyGoal {
  id: string;
  title: string;
  description: string | null;
  unit: string;
  targetValue: number;
  currentValue: number;
  targetDate: string | null;
  status: "ACTIVE" | "COMPLETED" | "ARCHIVED";
  completedAt: ISODate | null;
  course: CourseRef | null;
  progress: number;
  celebrate?: boolean;
  achievements?: EarnedBadge[];
}

export interface AchievementItem extends EarnedBadge {
  criteria: string;
  threshold: number;
  current: number;
  progress: number;
  earned: boolean;
  earnedAt: ISODate | null;
  celebratedAt: ISODate | null;
}

export interface AchievementProgress {
  earnedCount: number;
  totalCount: number;
  items: AchievementItem[];
  recent: AchievementItem[];
}

export interface CalendarItem {
  id: string;
  source: "liveClass" | "assignment" | "studyPlan" | "event";
  title: string;
  start: ISODate;
  end: ISODate;
  allDay: boolean;
  color: string;
  course: CourseRef | null;
  status?: string;
  link: string | null;
  editable?: boolean;
}

export interface Resource {
  id: string;
  title: string;
  description: string | null;
  type: string;
  url: string | null;
  downloadCount: number;
  createdAt: ISODate;
  course: CourseRef | null;
  uploadedBy: string | null;
  file: { id: string; originalName: string; mimeType: string; size: number } | null;
  canEdit: boolean;
}

// ---------------------------------------------------------------------------
// Communication
// ---------------------------------------------------------------------------

export interface ConversationSummary {
  id: string;
  type: "DIRECT" | "COURSE";
  title: string;
  course: CourseRef | null;
  participants: UserSummary[];
  participantCount: number;
  avatarUrl: string | null;
  lastMessage: { id: string; body: string; createdAt: ISODate; senderId: string; senderName: string; mine: boolean } | null;
  lastMessageAt: ISODate | null;
  unreadCount: number;
  muted: boolean;
}

export interface Message {
  id: string;
  conversationId: string;
  body: string;
  deleted: boolean;
  createdAt: ISODate;
  editedAt: ISODate | null;
  sender: UserSummary;
  mine: boolean;
  attachments: FileRef[];
  readBy: { userId: string; readAt: ISODate }[];
  clientId?: string;
}

export interface MessagePage {
  messages: Message[];
  hasMore: boolean;
  nextBefore: ISODate | null;
}

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  body: string | null;
  link: string | null;
  data: Record<string, unknown> | null;
  readAt: ISODate | null;
  createdAt: ISODate;
}

// ---------------------------------------------------------------------------
// Dashboards
// ---------------------------------------------------------------------------

export interface Greeting {
  firstName: string;
  date: string;
  timezone: string;
}

export interface StudentDashboard {
  greeting: Greeting;
  stats: { overallProgress: number; gpa: number | null; gpaLabel: string; attendanceRate: number | null; currentStreak: number; longestStreak: number; activeToday: boolean };
  progress: OverallProgress;
  todayClasses: { id: string; title: string; startTime: ISODate; endTime: ISODate; status: LiveClassStatus; course: CourseRef; teacherName: string; canJoin: boolean; attendance: AttendanceStatus | null }[];
  upcomingAssignments: { id: string; title: string; dueDate: ISODate; priority: Priority; course: CourseRef; progress: number; status: SubmissionStatus | "NOT_STARTED" }[];
  todayPlans: StudyPlan[];
  courses: { id: string; title: string; code: string; color: string; icon: string; teacherName: string | null; progress: number; completedLessons: number; totalLessons: number; lastLessonId: string | null }[];
  performance: PerformancePoint[];
  achievements: { earnedCount: number; totalCount: number; recent: AchievementItem[] };
  goals: StudyGoal[];
  unreadNotifications: number;
}

export interface TeacherDashboard {
  greeting: Greeting;
  stats: { courses: number; students: number; pendingGrading: number; todayClasses: number; upcomingClasses: number; attendanceRate: number | null };
  todayClasses: { id: string; title: string; startTime: ISODate; endTime: ISODate; status: LiveClassStatus; course: CourseRef; canStart: boolean }[];
  toGrade: { submissionId: string; submittedAt: ISODate | null; isLate: boolean; student: UserSummary; assignment: { id: string; title: string; maximumMarks: number }; course: CourseRef }[];
  deadlines: { id: string; title: string; dueDate: ISODate; priority: Priority; course: CourseRef; submitted: number }[];
  courses: { id: string; title: string; code: string; color: string; icon: string; status: CourseStatus; students: number; averageProgress: number }[];
  performance: PerformancePoint[];
  unreadNotifications: number;
}

export interface AdminDashboard {
  greeting: Greeting;
  stats: { students: number; teachers: number; invited: number; activeCourses: number; draftCourses: number; activeEnrollments: number; classesToday: number; liveNow: number; attendanceRate: number | null; pendingGrading: number };
  attendance: AttendanceCounts & { rate: number | null };
  performance: PerformancePoint[];
  enrollmentTrend: { month: string; label: string; count: number }[];
  topCourses: { id: string; title: string; code: string; color: string; icon: string; students: number; averageProgress: number }[];
  recentActivity: { id: string; action: string; entityType: string; entityId: string | null; createdAt: ISODate; actor: string }[];
  unreadNotifications: number;
}

export interface ReportData {
  kind: string;
  title: string;
  generatedAt: ISODate;
  columns: { key: string; label: string; type?: "text" | "number" | "percent" | "date" }[];
  rows: Record<string, string | number | null>[];
  summary: Record<string, string | number | null>;
}
