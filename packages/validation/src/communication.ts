import { z } from "zod";
import { ANNOUNCEMENT_AUDIENCES, CLIENT_PLATFORMS, NOTIFICATION_TYPES } from "@learnova/constants";
import { fileIds, paginationQuery, trimmed, uuid } from "./common";

export const conversationCreateSchema = z
  .object({
    participantId: uuid.optional(),
    courseId: uuid.optional(),
    message: z.string().trim().max(5000).optional(),
  })
  .refine((v) => Boolean(v.participantId) !== Boolean(v.courseId), {
    message: "Choose a person or a course",
    path: ["participantId"],
  });
export type ConversationCreateInput = z.infer<typeof conversationCreateSchema>;

export const messageSchema = z
  .object({
    body: z.string().trim().max(5000, "Messages can be at most 5000 characters").default(""),
    attachmentFileIds: fileIds,
    /** Client-generated id echoed back so optimistic messages can be matched. */
    clientId: z.string().max(64).optional(),
  })
  .refine((v) => v.body.length > 0 || v.attachmentFileIds.length > 0, { message: "Write a message", path: ["body"] });
export type MessageInput = z.infer<typeof messageSchema>;

export const messageListQuery = z.object({
  before: z.iso.datetime({ offset: true }).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type MessageListQuery = z.infer<typeof messageListQuery>;

export const notificationListQuery = paginationQuery.extend({
  unread: z.enum(["true", "false"]).optional(),
  type: z.enum(NOTIFICATION_TYPES).optional(),
});
export type NotificationListQuery = z.infer<typeof notificationListQuery>;

export const pushTokenSchema = z.object({
  token: z
    .string()
    .trim()
    .min(10)
    .max(255)
    .regex(/^(Expo(nent)?PushToken\[[^\]]+\]|[A-Za-z0-9:_-]+)$/, "Invalid push token"),
  platform: z.enum(CLIENT_PLATFORMS),
  deviceName: z.string().trim().max(120).optional(),
});
export type PushTokenInput = z.infer<typeof pushTokenSchema>;

export const announcementSchema = z.object({
  courseId: uuid.nullish(),
  title: trimmed(160, "Title"),
  body: trimmed(10_000, "Message"),
  audience: z.enum(ANNOUNCEMENT_AUDIENCES).default("EVERYONE"),
});
export type AnnouncementInput = z.infer<typeof announcementSchema>;
