/** Socket.IO event names shared by the API and both clients. */
export const SOCKET_EVENTS = {
  MESSAGE_SENT: "message:sent",
  MESSAGE_RECEIVED: "message:received",
  MESSAGE_READ: "message:read",
  NOTIFICATION_CREATED: "notification:created",
  NOTIFICATION_READ: "notification:read",
  ASSIGNMENT_CREATED: "assignment:created",
  ASSIGNMENT_SUBMITTED: "assignment:submitted",
  ASSIGNMENT_GRADED: "assignment:graded",
  ATTENDANCE_UPDATED: "attendance:updated",
  COURSE_UPDATED: "course:updated",
  ENROLLMENT_CREATED: "enrollment:created",
  LESSON_COMPLETED: "lesson:completed",
  PROGRESS_UPDATED: "progress:updated",
  ACHIEVEMENT_EARNED: "achievement:earned",
  LIVECLASS_STARTED: "liveclass:started",
  LIVECLASS_ENDED: "liveclass:ended",
  SCHEDULE_UPDATED: "schedule:updated",
} as const;

export type SocketEventName = (typeof SOCKET_EVENTS)[keyof typeof SOCKET_EVENTS];

/** Query-key roots each server event makes stale, shared by the web and mobile clients. */
export const SOCKET_INVALIDATES: Record<SocketEventName, readonly string[]> = {
  [SOCKET_EVENTS.MESSAGE_SENT]: ["conversations", "messages"],
  [SOCKET_EVENTS.MESSAGE_RECEIVED]: ["conversations", "messages"],
  [SOCKET_EVENTS.MESSAGE_READ]: ["conversations", "messages"],
  [SOCKET_EVENTS.NOTIFICATION_CREATED]: ["notifications"],
  [SOCKET_EVENTS.NOTIFICATION_READ]: ["notifications"],
  [SOCKET_EVENTS.ASSIGNMENT_CREATED]: ["assignments", "calendar", "dashboard"],
  [SOCKET_EVENTS.ASSIGNMENT_SUBMITTED]: ["assignments", "submissions", "dashboard"],
  [SOCKET_EVENTS.ASSIGNMENT_GRADED]: ["grades", "assignments", "submissions", "dashboard", "progress"],
  [SOCKET_EVENTS.ATTENDANCE_UPDATED]: ["attendance", "dashboard", "progress"],
  [SOCKET_EVENTS.COURSE_UPDATED]: ["courses", "lessons", "dashboard"],
  [SOCKET_EVENTS.ENROLLMENT_CREATED]: ["courses", "enrollments", "dashboard", "students"],
  [SOCKET_EVENTS.LESSON_COMPLETED]: ["progress", "courses", "dashboard"],
  [SOCKET_EVENTS.PROGRESS_UPDATED]: ["progress", "dashboard", "courses", "grades"],
  [SOCKET_EVENTS.ACHIEVEMENT_EARNED]: ["achievements", "dashboard"],
  [SOCKET_EVENTS.LIVECLASS_STARTED]: ["live-classes", "dashboard", "calendar"],
  [SOCKET_EVENTS.LIVECLASS_ENDED]: ["live-classes", "dashboard", "calendar", "attendance"],
  [SOCKET_EVENTS.SCHEDULE_UPDATED]: ["live-classes", "calendar", "dashboard", "study-plans"],
};

/** Client → server control events. */
export const SOCKET_CLIENT_EVENTS = {
  SUBSCRIBE_COURSE: "course:subscribe",
  UNSUBSCRIBE_COURSE: "course:unsubscribe",
  JOIN_CONVERSATION: "conversation:join",
  LEAVE_CONVERSATION: "conversation:leave",
  TYPING: "conversation:typing",
} as const;

export const socketRooms = {
  user: (userId: string) => `user:${userId}`,
  course: (courseId: string) => `course:${courseId}`,
  conversation: (conversationId: string) => `conversation:${conversationId}`,
  role: (role: string) => `role:${role}`,
};
