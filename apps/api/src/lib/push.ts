import { Expo, type ExpoPushMessage } from "expo-server-sdk";
import { env, isTest } from "../config/env";
import { logger } from "../config/logger";
import { prisma } from "./prisma";

const expo = new Expo({ accessToken: env.EXPO_ACCESS_TOKEN });

export interface PushPayload {
  title: string;
  body?: string | null;
  data?: Record<string, unknown>;
}

/** Push to every active device of a user. Invalid tokens are revoked. */
export async function sendPush(userId: string, payload: PushPayload): Promise<number> {
  if (isTest) return 0;
  const tokens = await prisma.pushToken.findMany({ where: { userId, revokedAt: null }, select: { id: true, token: true } });
  const valid = tokens.filter((t) => Expo.isExpoPushToken(t.token));
  if (valid.length === 0) return 0;

  const messages: ExpoPushMessage[] = valid.map((t) => ({
    to: t.token,
    title: payload.title,
    body: payload.body ?? undefined,
    data: payload.data,
    sound: "default",
    channelId: "default",
  }));

  let delivered = 0;
  for (const [index, chunk] of expo.chunkPushNotifications(messages).entries()) {
    const tickets = await expo.sendPushNotificationsAsync(chunk);
    for (const [i, ticket] of tickets.entries()) {
      const token = valid[index * 100 + i];
      if (ticket.status === "ok") delivered++;
      else if (ticket.details?.error === "DeviceNotRegistered" && token) {
        await prisma.pushToken.update({ where: { id: token.id }, data: { revokedAt: new Date() } });
      } else {
        logger.warn({ error: ticket.message }, "push ticket error");
      }
    }
  }
  return delivered;
}
