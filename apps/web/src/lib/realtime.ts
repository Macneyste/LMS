import { useEffect } from "react";
import { io, type Socket } from "socket.io-client";
import { SOCKET_CLIENT_EVENTS, SOCKET_EVENTS, type SocketEventName } from "@learnova/constants";
import { queryClient } from "./query";

/** Query-key roots each server event makes stale. */
const invalidates: Record<SocketEventName, string[]> = {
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

let socket: Socket | null = null;
const listeners = new Set<(event: SocketEventName, payload: unknown) => void>();

export function getSocket() {
  return socket;
}

/** Subscribe to every realtime event (used for toasts and live thread updates). */
export function onRealtime(listener: (event: SocketEventName, payload: unknown) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Open the authenticated socket while a user is signed in; close it on sign-out. */
export function useRealtime(userId: string | null | undefined) {
  useEffect(() => {
    if (!userId) return;
    const url = import.meta.env.VITE_API_URL || undefined;
    const s = io(url ?? "", { path: "/socket.io", withCredentials: true, transports: ["websocket", "polling"] });
    socket = s;
    for (const event of Object.keys(invalidates) as SocketEventName[]) {
      s.on(event, (payload: unknown) => {
        for (const key of invalidates[event]) void queryClient.invalidateQueries({ queryKey: [key] });
        for (const listener of listeners) listener(event, payload);
      });
    }
    return () => {
      s.disconnect();
      if (socket === s) socket = null;
    };
  }, [userId]);
}

/** Join a conversation room while a thread is open (typing indicators, read receipts). */
export function useConversationRoom(conversationId: string | undefined) {
  useEffect(() => {
    if (!conversationId || !socket) return;
    const s = socket;
    s.emit(SOCKET_CLIENT_EVENTS.JOIN_CONVERSATION, conversationId);
    return () => {
      s.emit(SOCKET_CLIENT_EVENTS.LEAVE_CONVERSATION, conversationId);
    };
  }, [conversationId]);
}
