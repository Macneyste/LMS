import { useEffect } from "react";
import { io, type Socket } from "socket.io-client";
import { SOCKET_CLIENT_EVENTS, SOCKET_INVALIDATES, type SocketEventName } from "@learnova/constants";
import { queryClient } from "./query";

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
    for (const event of Object.keys(SOCKET_INVALIDATES) as SocketEventName[]) {
      s.on(event, (payload: unknown) => {
        for (const key of SOCKET_INVALIDATES[event]) void queryClient.invalidateQueries({ queryKey: [key] });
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
