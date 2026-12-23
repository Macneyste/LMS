import { Platform } from "react-native";
import * as Device from "expo-device";
import { create } from "zustand";
import type { Me } from "@learnova/shared-types";
import { api, onSessionExpired } from "./api";
import { queryClient } from "./query";
import { tokenStore } from "./tokens";

type Status = "loading" | "authenticated" | "anonymous" | "expired";

interface AuthState {
  user: Me | null;
  status: Status;
  bootstrap(): Promise<void>;
  signIn(email: string, password: string): Promise<Me>;
  signOut(options?: { everywhere?: boolean }): Promise<void>;
  setUser(user: Me): void;
}

export const platform = Platform.OS === "ios" ? "IOS" : "ANDROID";

export const useAuth = create<AuthState>((set) => ({
  user: null,
  status: "loading",

  async bootstrap() {
    const refresh = await tokenStore.getRefreshToken();
    if (!refresh) {
      set({ user: null, status: "anonymous" });
      return;
    }
    try {
      set({ user: await api.auth.me(), status: "authenticated" });
    } catch {
      await tokenStore.clear();
      set({ user: null, status: "anonymous" });
    }
  },

  async signIn(email, password) {
    const session = await api.auth.login({ email, password, platform, deviceName: Device.deviceName ?? Device.modelName ?? undefined });
    if (!session.accessToken || !session.refreshToken) throw new Error("The server did not return a mobile session.");
    await tokenStore.setTokens({ accessToken: session.accessToken, refreshToken: session.refreshToken });
    const user = session.user ?? (await api.auth.me());
    queryClient.clear();
    set({ user, status: "authenticated" });
    return user;
  },

  async signOut(options) {
    try {
      if (options?.everywhere) await api.auth.logoutAll();
      else await api.auth.logout((await tokenStore.getRefreshToken()) ?? undefined);
    } catch {
      // Signing out locally still matters when the server cannot be reached.
    } finally {
      await tokenStore.clear();
      queryClient.clear();
      set({ user: null, status: "anonymous" });
    }
  },

  setUser(user) {
    set({ user });
  },
}));

onSessionExpired(() => {
  if (useAuth.getState().status !== "authenticated") return;
  queryClient.clear();
  void tokenStore.clear();
  useAuth.setState({ user: null, status: "expired" });
});
