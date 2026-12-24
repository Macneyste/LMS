import { createServer, type Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";
import { SOCKET_CLIENT_EVENTS, SOCKET_EVENTS } from "@learnova/constants";
import type { Server } from "socket.io";
import { io as connect, type Socket } from "socket.io-client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../src/lib/prisma";
import { createSocketServer } from "../src/sockets";
import { app, as, bearer, USERS } from "./helpers";

let http: HttpServer;
let io: Server;
let url: string;
const sockets: Socket[] = [];

let mehta: Awaited<ReturnType<typeof bearer>>;
let ananya: Awaited<ReturnType<typeof bearer>>;
let rahul: Awaited<ReturnType<typeof bearer>>;

function open(token?: string) {
  const socket = connect(url, { path: "/socket.io", transports: ["websocket"], auth: token ? { token } : {}, reconnection: false, forceNew: true });
  sockets.push(socket);
  return socket;
}

function connected(socket: Socket) {
  return new Promise<void>((resolve, reject) => {
    socket.once("connect", () => resolve());
    socket.once("connect_error", reject);
  });
}

function next<T>(socket: Socket, event: string, timeout = 5000) {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`no ${event} within ${timeout} ms`)), timeout);
    socket.once(event, (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

function ask(socket: Socket, event: string, arg: unknown) {
  return socket.timeout(5000).emitWithAck(event, arg) as Promise<{ ok: boolean; error?: string }>;
}

beforeAll(async () => {
  [mehta, ananya, rahul] = await Promise.all([USERS.mehta, USERS.ananya, USERS.rahul].map(bearer));
  http = createServer(app);
  io = await createSocketServer(http);
  await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", resolve));
  url = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
});

afterAll(async () => {
  for (const s of sockets) s.disconnect();
  await io.close();
});

describe("Socket.IO gateway", () => {
  it("refuses connections without a valid token", async () => {
    await expect(connected(open())).rejects.toThrow("unauthorized");
    await expect(connected(open("not-a-token"))).rejects.toThrow();
  });

  it("delivers a new message to the recipient's own room", async () => {
    const teacher = open(mehta.token);
    await connected(teacher);
    const conversation = await as(ananya.token).post("/conversations", { participantId: mehta.user.id });
    expect(conversation.status).toBe(201);

    const received = next<{ conversationId: string }>(teacher, SOCKET_EVENTS.MESSAGE_RECEIVED);
    const sent = await as(ananya.token).post(`/conversations/${conversation.body.data.id}/messages`, { body: "Socket test", clientId: "socket-1" });
    expect(sent.status).toBe(201);
    expect((await received).conversationId).toBe(conversation.body.data.id);
  });

  it("only lets participants join a conversation room", async () => {
    const conversation = await as(ananya.token).post("/conversations", { participantId: mehta.user.id });
    const outsider = open(rahul.token);
    const member = open(ananya.token);
    await Promise.all([connected(outsider), connected(member)]);

    expect(await ask(outsider, SOCKET_CLIENT_EVENTS.JOIN_CONVERSATION, conversation.body.data.id)).toEqual({ ok: false, error: "forbidden" });
    expect(await ask(member, SOCKET_CLIENT_EVENTS.JOIN_CONVERSATION, conversation.body.data.id)).toEqual({ ok: true });
  });

  it("only lets students subscribe to courses they are enrolled in", async () => {
    const mine = await prisma.enrollment.findFirstOrThrow({ where: { studentId: rahul.user.id, status: "ACTIVE" } });
    const other = await prisma.course.findFirstOrThrow({ where: { enrollments: { none: { studentId: rahul.user.id } } } });
    const student = open(rahul.token);
    await connected(student);

    expect(await ask(student, SOCKET_CLIENT_EVENTS.SUBSCRIBE_COURSE, mine.courseId)).toEqual({ ok: true });
    expect(await ask(student, SOCKET_CLIENT_EVENTS.SUBSCRIBE_COURSE, other.id)).toEqual({ ok: false, error: "forbidden" });
  });

  it("tells the course room when a teacher records attendance", async () => {
    const course = await prisma.course.findFirstOrThrow({ where: { code: "DS" } });
    // Re-record an existing mark so the seeded statistics other tests rely on stay the same.
    const record = await prisma.attendance.findFirstOrThrow({ where: { studentId: ananya.user.id, liveClass: { courseId: course.id } } });
    const student = open(ananya.token);
    await connected(student);
    expect(await ask(student, SOCKET_CLIENT_EVENTS.SUBSCRIBE_COURSE, course.id)).toEqual({ ok: true });

    const updated = next<{ liveClassId: string; courseId: string }>(student, SOCKET_EVENTS.ATTENDANCE_UPDATED);
    const res = await as(mehta.token).post("/attendance/bulk", { liveClassId: record.liveClassId, records: [{ studentId: ananya.user.id, status: record.status }] });
    expect(res.status).toBe(200);
    expect(await updated).toMatchObject({ liveClassId: record.liveClassId, courseId: course.id });
  });
});
