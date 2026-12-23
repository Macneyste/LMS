import request from "supertest";
import { createApp } from "../src/app";

export const app = createApp();
export const PASSWORD = "Learnova@123";

export const USERS = {
  admin: "admin@learnova.edu",
  mehta: "mehta@learnova.edu",
  iyer: "iyer@learnova.edu",
  ananya: "ananya.sharma@learnova.edu",
  rahul: "rahul.gupta@learnova.edu",
  priya: "priya.patel@learnova.edu",
  arjun: "arjun.reddy@learnova.edu",
} as const;

/** Signs in as a mobile client and returns a bearer token plus the user id. */
export async function bearer(email: string) {
  const res = await request(app).post("/api/v1/auth/login").send({ email, password: PASSWORD, platform: "ANDROID", deviceName: "vitest" });
  if (res.status !== 200) throw new Error(`login failed for ${email}: ${res.status} ${JSON.stringify(res.body)}`);
  return { token: res.body.data.accessToken as string, refreshToken: res.body.data.refreshToken as string, user: res.body.data.user as { id: string; role: string } };
}

export function as(token: string) {
  const auth = { Authorization: `Bearer ${token}` };
  return {
    get: (url: string) => request(app).get(`/api/v1${url}`).set(auth),
    post: (url: string, body?: object) => request(app).post(`/api/v1${url}`).set(auth).send(body ?? {}),
    patch: (url: string, body?: object) => request(app).patch(`/api/v1${url}`).set(auth).send(body ?? {}),
    delete: (url: string) => request(app).delete(`/api/v1${url}`).set(auth),
  };
}
