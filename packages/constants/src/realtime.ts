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
