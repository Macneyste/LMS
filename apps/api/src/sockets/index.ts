import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { createAdapter } from "@socket.io/redis-adapter";
import { SOCKET_CLIENT_EVENTS, socketRooms } from "@learnova/constants";
import { allowedOrigins } from "../config/env";
import { logger } from "../config/logger";
import { redisConnection } from "../jobs/queue";
import { prisma } from "../lib/prisma";
import { attachRealtime } from "../lib/realtime";
import { ACCESS_COOKIE, resolveUser } from "../middleware/auth";
import { assertCourseAccess, visibleCourseIds } from "../services/access.service";
import type { AuthUser } from "../types/express";

function cookieValue(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return undefined;
}

type Ack = (result: { ok: boolean; error?: string }) => void;

/**
 * Socket.IO gateway. Every connection is authenticated (bearer token in
 * `auth.token` for mobile, the HttpOnly access cookie for web). Clients are
 * placed in their private user room and in rooms for courses they may see;
 * further room joins are authorised individually.
 */
export async function createSocketServer(httpServer: HttpServer): Promise<Server> {
  const io = new Server(httpServer, {
    path: "/socket.io",
    cors: { origin: allowedOrigins, credentials: true },
    // Brief disconnections replay missed events; clients also refetch on reconnect.
    connectionStateRecovery: { maxDisconnectionDuration: 2 * 60_000, skipMiddlewares: false },
    pingInterval: 25_000,
    pingTimeout: 20_000,
  });

  const redis = redisConnection();
  if (redis) {
    const pub = redis.duplicate();
    const sub = redis.duplicate();
    io.adapter(createAdapter(pub, sub));
  }

  io.use(async (socket, next) => {
    try {
      const token = typeof socket.handshake.auth?.token === "string" ? socket.handshake.auth.token : undefined;
      const cookie = cookieValue(socket.handshake.headers.cookie, ACCESS_COOKIE);
      const user = token ? await resolveUser(token, "bearer") : cookie ? await resolveUser(cookie, "cookie") : null;
      if (!user) return next(new Error("unauthorized"));
      if (!token) {
        const origin = socket.handshake.headers.origin;
        if (origin && !allowedOrigins.includes(origin)) return next(new Error("forbidden origin"));
      }
      socket.data.user = user;
      socket.data.token = token ?? cookie;
      next();
    } catch (err) {
      next(err as Error);
    }
  });

  io.on("connection", (socket) => {
    const user = socket.data.user as AuthUser;
    void socket.join([socketRooms.user(user.id), socketRooms.role(user.role)]);
    // Every handler is registered before anything is awaited, so events a
    // client sends straight after connecting (rejoining a conversation after a
    // reconnect, for example) are never dropped.

    socket.on(SOCKET_CLIENT_EVENTS.SUBSCRIBE_COURSE, async (courseId: unknown, ack?: Ack) => {
      try {
        if (typeof courseId !== "string") throw new Error("invalid course");
        await assertCourseAccess(user, courseId);
        await socket.join(socketRooms.course(courseId));
        ack?.({ ok: true });
      } catch {
        ack?.({ ok: false, error: "forbidden" });
      }
    });

    socket.on(SOCKET_CLIENT_EVENTS.UNSUBSCRIBE_COURSE, async (courseId: unknown) => {
      if (typeof courseId === "string") await socket.leave(socketRooms.course(courseId));
    });

    socket.on(SOCKET_CLIENT_EVENTS.JOIN_CONVERSATION, async (conversationId: unknown, ack?: Ack) => {
      if (typeof conversationId !== "string") return ack?.({ ok: false, error: "invalid" });
      const member = await prisma.conversationParticipant.findUnique({
        where: { conversationId_userId: { conversationId, userId: user.id } },
        select: { id: true },
      }).catch(() => null);
      if (!member) return ack?.({ ok: false, error: "forbidden" });
      await socket.join(socketRooms.conversation(conversationId));
      ack?.({ ok: true });
    });

    socket.on(SOCKET_CLIENT_EVENTS.LEAVE_CONVERSATION, async (conversationId: unknown) => {
      if (typeof conversationId === "string") await socket.leave(socketRooms.conversation(conversationId));
    });

    socket.on(SOCKET_CLIENT_EVENTS.TYPING, (payload: unknown) => {
      const conversationId = (payload as { conversationId?: unknown })?.conversationId;
      if (typeof conversationId !== "string" || !socket.rooms.has(socketRooms.conversation(conversationId))) return;
      socket.to(socketRooms.conversation(conversationId)).emit(SOCKET_CLIENT_EVENTS.TYPING, { conversationId, userId: user.id });
    });

    // Re-validate the session periodically so revoked sessions are dropped.
    const timer = setInterval(async () => {
      const still = socket.data.token ? await resolveUser(socket.data.token, user.via) : null;
      if (!still) {
        socket.emit("session:expired");
        socket.disconnect(true);
      }
    }, 60_000);
    socket.on("disconnect", () => clearInterval(timer));

    // Course rooms need a database query, so they are joined last.
    visibleCourseIds(user)
      .then((courses) => (courses ? socket.join(courses.map(socketRooms.course)) : undefined))
      .catch((err: unknown) => logger.error({ err, userId: user.id }, "could not join course rooms"));
  });

  attachRealtime(io);
  logger.info("Socket.IO gateway ready");
  return io;
}
