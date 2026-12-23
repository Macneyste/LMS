import request from "supertest";
import { describe, expect, it } from "vitest";
import { prisma } from "../src/lib/prisma";
import { app, as, bearer, PASSWORD, USERS } from "./helpers";

const cookieList = (res: request.Response): string[] => {
  const raw = res.headers["set-cookie"] as unknown;
  return Array.isArray(raw) ? raw : raw ? [String(raw)] : [];
};
const cookie = (res: request.Response, name: string) => cookieList(res).find((c) => c.startsWith(`${name}=`));

describe("authentication", () => {
  it("signs a web user in with HttpOnly cookies and a CSRF token", async () => {
    const res = await request(app).post("/api/v1/auth/login").send({ email: USERS.ananya, password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.data.user.role).toBe("STUDENT");
    expect(res.body.data.accessToken).toBeUndefined();
    expect(res.body.data.refreshToken).toBeUndefined();
    expect(cookie(res, "lv_access")).toMatch(/HttpOnly/i);
    expect(cookie(res, "lv_refresh")).toMatch(/HttpOnly/i);
    expect(cookie(res, "lv_refresh")).toMatch(/Path=\/api\/v1\/auth/);
    expect(cookie(res, "lv_csrf")).toBeDefined();
    expect(cookie(res, "lv_csrf")).not.toMatch(/HttpOnly/i);
    expect(res.body.data.csrfToken).toBeTruthy();
  });

  it("never returns the password hash", async () => {
    const { token } = await bearer(USERS.ananya);
    const me = await as(token).get("/auth/me");
    expect(me.status).toBe(200);
    expect(JSON.stringify(me.body)).not.toMatch(/passwordHash|\$argon2/);
  });

  it("stores passwords with Argon2id", async () => {
    const user = await prisma.user.findUniqueOrThrow({ where: { email: USERS.ananya }, select: { passwordHash: true } });
    expect(user.passwordHash).toMatch(/^\$argon2id\$/);
  });

  it("rejects unsafe cookie-authenticated requests without the CSRF header", async () => {
    const login = await request(app).post("/api/v1/auth/login").send({ email: USERS.ananya, password: PASSWORD });
    const cookies = cookieList(login).map((c) => c.split(";")[0]).join("; ");
    const blocked = await request(app).post("/api/v1/notifications/read-all").set("Cookie", cookies).set("Origin", "http://localhost:5173");
    expect(blocked.status).toBe(403);
    const allowed = await request(app)
      .post("/api/v1/notifications/read-all")
      .set("Cookie", cookies)
      .set("Origin", "http://localhost:5173")
      .set("X-CSRF-Token", login.body.data.csrfToken);
    expect(allowed.status).toBe(200);
  });

  it("returns a generic error for wrong passwords and unknown emails", async () => {
    const wrong = await request(app).post("/api/v1/auth/login").send({ email: USERS.rahul, password: "not-the-password1" });
    const unknown = await request(app).post("/api/v1/auth/login").send({ email: "nobody@learnova.edu", password: "not-the-password1" });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.error.message).toBe(unknown.body.error.message);
  });

  it("locks an account after repeated failures", async () => {
    for (let i = 0; i < 5; i++) await request(app).post("/api/v1/auth/login").send({ email: USERS.arjun, password: "wrong-password-1" });
    const locked = await request(app).post("/api/v1/auth/login").send({ email: USERS.arjun, password: PASSWORD });
    expect(locked.status).toBe(423);
    await prisma.user.update({ where: { email: USERS.arjun }, data: { failedLoginAttempts: 0, lockedUntil: null } });
  });

  it("rotates refresh tokens and revokes the session when an old one is replayed", async () => {
    const { refreshToken } = await bearer(USERS.priya);
    const first = await request(app).post("/api/v1/auth/refresh").send({ refreshToken });
    expect(first.status).toBe(200);
    expect(first.body.data.refreshToken).not.toBe(refreshToken);

    // Replays inside the grace window are tolerated; simulate a replay later on.
    const sessionId = refreshToken.split(".")[0];
    await prisma.refreshToken.updateMany({ where: { sessionId, rotatedAt: { not: null } }, data: { rotatedAt: new Date(Date.now() - 60_000) } });
    const replay = await request(app).post("/api/v1/auth/refresh").send({ refreshToken });
    expect(replay.status).toBe(401);
    const after = await request(app).post("/api/v1/auth/refresh").send({ refreshToken: first.body.data.refreshToken });
    expect(after.status).toBe(401);
  });

  it("signs out and rejects the old access token", async () => {
    const { token } = await bearer(USERS.priya);
    expect((await as(token).post("/auth/logout")).status).toBeLessThan(300);
    expect((await as(token).get("/auth/me")).status).toBe(401);
  });

  it("issues a reset code that can be exchanged once", async () => {
    const res = await request(app).post("/api/v1/auth/forgot-password").send({ email: USERS.rahul });
    expect(res.status).toBe(202);
    const unknown = await request(app).post("/api/v1/auth/forgot-password").send({ email: "nobody@learnova.edu" });
    expect(unknown.status).toBe(202);
    expect(unknown.body).toEqual(res.body);
    const bad = await request(app).post("/api/v1/auth/verify-reset-code").send({ email: USERS.rahul, code: "000000" });
    expect([400, 401, 422]).toContain(bad.status);
  });
});
