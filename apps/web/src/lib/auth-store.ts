import { create } from "zustand";
import type { Me } from "@learnova/shared-types";
import { api, onSessionExpired } from "./api";
import { queryClient } from "./query";

type Status = "loading" | "authenticated" | "anonymous" | "expired";

interface AuthState {
  user: Me | null;
  status: Status;
  /** Load the signed-in user from the HttpOnly session cookie. */
  bootstrap(): Promise<void>;
  signIn(email: string, password: string): Promise<Me>;
  signOut(): Promise<void>;
  setUser(user: Me): void;
}

export const useAuth = create<AuthState>((set, get) => ({
  user: null,
  status: "loading",

  async bootstrap() {
    try {
      const user = await api.auth.me();
      set({ user, status: "authenticated" });
    } catch {
      set({ user: null, status: "anonymous" });
    }
  },

  async signIn(email, password) {
    await api.auth.login({ email, password, platform: "WEB" });
    const user = await api.auth.me();
    queryClient.clear();
    set({ user, status: "authenticated" });
    return user;
  },

  async signOut() {
    try {
      await api.auth.logout();
    } finally {
      queryClient.clear();
      set({ user: null, status: get().status === "expired" ? "expired" : "anonymous" });
    }
  },

  setUser(user) {
    set({ user });
  },
}));

// A refresh that fails while someone is signed in means the session lapsed.
onSessionExpired(() => {
  const { status } = useAuth.getState();
  if (status === "authenticated") {
    queryClient.clear();
    useAuth.setState({ user: null, status: "expired" });
  }
});
