import * as SecureStore from "expo-secure-store";
import type { Me } from "@learnova/shared-types";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { tokenStore } from "@/lib/tokens";

jest.mock("expo-device", () => ({ deviceName: "Test phone", modelName: "Test model" }));

jest.mock("../src/lib/api", () => {
  const expiry: { handler?: () => void } = {};
  return {
    api: { auth: { me: jest.fn(), login: jest.fn(), logout: jest.fn(), logoutAll: jest.fn() } },
    onSessionExpired: (handler: () => void) => {
      expiry.handler = handler;
    },
    __expiry: expiry,
  };
});

const { __expiry: expiry } = jest.requireMock("../src/lib/api") as { __expiry: { handler?: () => void } };
const auth = api.auth as unknown as Record<"me" | "login" | "logout" | "logoutAll", jest.Mock>;
const student = { id: "u1", email: "ananya.sharma@learnova.edu", firstName: "Ananya", role: "STUDENT" } as Me;
const session = { accessToken: "access-1", refreshToken: "refresh-1", user: student };

/** What a fresh launch of the app looks like: nothing in memory, storage untouched. */
function relaunch() {
  useAuth.setState({ user: null, status: "loading" });
}

beforeEach(async () => {
  for (const fn of Object.values(auth)) fn.mockReset();
  await tokenStore.clear();
  relaunch();
});

describe("mobile session", () => {
  it("keeps both tokens in secure storage after signing in", async () => {
    auth.login.mockResolvedValue(session);
    await useAuth.getState().signIn("ananya.sharma@learnova.edu", "secret");

    expect(auth.login).toHaveBeenCalledWith(expect.objectContaining({ email: "ananya.sharma@learnova.edu", platform: expect.stringMatching(/^(IOS|ANDROID)$/), deviceName: "Test phone" }));
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith("learnova.access", "access-1");
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith("learnova.refresh", "refresh-1");
    expect(useAuth.getState()).toMatchObject({ status: "authenticated", user: student });
  });

  it("restores the session on the next launch", async () => {
    auth.login.mockResolvedValue(session);
    await useAuth.getState().signIn("ananya.sharma@learnova.edu", "secret");
    relaunch();

    auth.me.mockResolvedValue(student);
    await useAuth.getState().bootstrap();
    expect(auth.me).toHaveBeenCalledTimes(1);
    expect(useAuth.getState()).toMatchObject({ status: "authenticated", user: student });
  });

  it("starts signed out when nothing is stored", async () => {
    await useAuth.getState().bootstrap();
    expect(auth.me).not.toHaveBeenCalled();
    expect(useAuth.getState()).toMatchObject({ status: "anonymous", user: null });
  });

  it("forgets a stored session the server no longer accepts", async () => {
    await tokenStore.setTokens({ accessToken: "old", refreshToken: "revoked" });
    auth.me.mockRejectedValue(new Error("401"));
    await useAuth.getState().bootstrap();

    expect(useAuth.getState().status).toBe("anonymous");
    expect(await tokenStore.getRefreshToken()).toBeNull();
    expect(await tokenStore.getAccessToken()).toBeNull();
  });

  it("signs out locally even when the server cannot be reached", async () => {
    auth.login.mockResolvedValue(session);
    await useAuth.getState().signIn("ananya.sharma@learnova.edu", "secret");
    auth.logout.mockRejectedValue(new Error("offline"));

    await useAuth.getState().signOut();
    expect(auth.logout).toHaveBeenCalledWith("refresh-1");
    expect(await tokenStore.getRefreshToken()).toBeNull();
    expect(useAuth.getState()).toMatchObject({ status: "anonymous", user: null });
  });

  it("signs out of every device on request", async () => {
    auth.login.mockResolvedValue(session);
    await useAuth.getState().signIn("ananya.sharma@learnova.edu", "secret");
    auth.logoutAll.mockResolvedValue(undefined);

    await useAuth.getState().signOut({ everywhere: true });
    expect(auth.logoutAll).toHaveBeenCalledTimes(1);
    expect(auth.logout).not.toHaveBeenCalled();
  });

  it("marks the session expired when the refresh token is refused", async () => {
    auth.login.mockResolvedValue(session);
    await useAuth.getState().signIn("ananya.sharma@learnova.edu", "secret");

    expiry.handler?.();
    expect(useAuth.getState()).toMatchObject({ status: "expired", user: null });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(await tokenStore.getRefreshToken()).toBeNull();
  });
});
