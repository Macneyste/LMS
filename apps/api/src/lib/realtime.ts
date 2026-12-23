import type { Server } from "socket.io";
import { socketRooms, type SocketEventName } from "@learnova/constants";

/**
 * Thin emitter used by services. The Socket.IO server registers itself at
 * start-up; until then (seed scripts, unit tests) events are recorded only.
 */
let io: Server | null = null;

export interface EmittedEvent {
  room: string;
  event: SocketEventName;
  payload: unknown;
}

const recent: EmittedEvent[] = [];

export function attachRealtime(server: Server) {
  io = server;
}

function emit(room: string, event: SocketEventName, payload: unknown) {
  recent.push({ room, event, payload });
  if (recent.length > 200) recent.shift();
  io?.to(room).emit(event, payload);
}

export const realtime = {
  toUser(userId: string, event: SocketEventName, payload: unknown) {
    emit(socketRooms.user(userId), event, payload);
  },
  toUsers(userIds: Iterable<string>, event: SocketEventName, payload: unknown) {
    for (const id of new Set(userIds)) emit(socketRooms.user(id), event, payload);
  },
  toCourse(courseId: string, event: SocketEventName, payload: unknown) {
    emit(socketRooms.course(courseId), event, payload);
  },
  toConversation(conversationId: string, event: SocketEventName, payload: unknown) {
    emit(socketRooms.conversation(conversationId), event, payload);
  },
  /** Recently emitted events (used by tests). */
  recent(): readonly EmittedEvent[] {
    return recent;
  },
  clearRecent() {
    recent.length = 0;
  },
};
