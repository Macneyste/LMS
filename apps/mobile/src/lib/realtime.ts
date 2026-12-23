import { useEffect } from "react";
import { io } from "socket.io-client";
import { SOCKET_INVALIDATES, type SocketEventName } from "@learnova/constants";
import { API_URL } from "./config";
import { queryClient } from "./query";
import { tokenStore } from "./tokens";

/** Live updates: each server event refreshes the queries it affects. */
export function useRealtime(userId: string | null | undefined) {
  useEffect(() => {
    if (!userId) return;
    const socket = io(API_URL, {
      path: "/socket.io",
      transports: ["websocket"],
      // Read the token on every (re)connect so a refreshed token is used.
      auth: (cb) => {
        void Promise.resolve(tokenStore.getAccessToken()).then((token) => cb({ token }));
      },
    });
    for (const event of Object.keys(SOCKET_INVALIDATES) as SocketEventName[]) {
      socket.on(event, () => {
        for (const key of SOCKET_INVALIDATES[event]) void queryClient.invalidateQueries({ queryKey: [key] });
      });
    }
    return () => {
      socket.disconnect();
    };
  }, [userId]);
}
