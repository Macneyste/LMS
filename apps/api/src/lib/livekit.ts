import { AccessToken, EgressClient, EncodedFileOutput, RoomServiceClient, S3Upload, WebhookReceiver } from "livekit-server-sdk";
import { env, features } from "../config/env";
import { logger } from "../config/logger";
import { ApiError } from "../utils/http";

/**
 * LiveKit integration. Everything here needs LIVEKIT_URL, LIVEKIT_API_KEY and
 * LIVEKIT_API_SECRET; without them live classes can still be scheduled, but
 * joining returns 503 with a clear message.
 */

const httpUrl = () => (env.LIVEKIT_URL ?? "").replace(/^ws/, "http");

function requireLiveKit() {
  if (!features.livekit) throw ApiError.unavailable("Live video is not configured on this server. Ask an administrator to set the LiveKit credentials.");
}

let rooms: RoomServiceClient | undefined;
let egress: EgressClient | undefined;

function roomClient() {
  requireLiveKit();
  rooms ??= new RoomServiceClient(httpUrl(), env.LIVEKIT_API_KEY, env.LIVEKIT_API_SECRET);
  return rooms;
}

function egressClient() {
  requireLiveKit();
  egress ??= new EgressClient(httpUrl(), env.LIVEKIT_API_KEY, env.LIVEKIT_API_SECRET);
  return egress;
}

export interface JoinGrant {
  url: string;
  token: string;
  roomName: string;
  identity: string;
  canPublish: boolean;
  isHost: boolean;
  expiresInSeconds: number;
}

/** Short-lived room token. Hosts can publish and moderate; students publish audio/video but not admin. */
export async function createJoinToken(opts: { roomName: string; identity: string; name: string; isHost: boolean; metadata?: Record<string, unknown> }): Promise<JoinGrant> {
  requireLiveKit();
  const ttl = 60 * 60 * 4;
  const at = new AccessToken(env.LIVEKIT_API_KEY, env.LIVEKIT_API_SECRET, {
    identity: opts.identity,
    name: opts.name,
    ttl,
    metadata: JSON.stringify({ ...opts.metadata, role: opts.isHost ? "host" : "participant" }),
  });
  at.addGrant({
    room: opts.roomName,
    roomJoin: true,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
    roomAdmin: opts.isHost,
    roomRecord: opts.isHost,
  });
  return {
    url: env.LIVEKIT_PUBLIC_URL ?? env.LIVEKIT_URL!,
    token: await at.toJwt(),
    roomName: opts.roomName,
    identity: opts.identity,
    canPublish: true,
    isHost: opts.isHost,
    expiresInSeconds: ttl,
  };
}

export async function ensureRoom(roomName: string, maxParticipants = 500) {
  await roomClient().createRoom({ name: roomName, emptyTimeout: 10 * 60, maxParticipants });
}

export async function closeRoom(roomName: string) {
  if (!features.livekit) return;
  try {
    await roomClient().deleteRoom(roomName);
  } catch (err) {
    logger.warn({ err, roomName }, "Could not delete LiveKit room (it may already be closed)");
  }
}

/** Starts a composite recording uploaded straight to the S3 bucket. Returns null when S3 is not configured. */
export async function startRecording(roomName: string, key: string): Promise<string | null> {
  if (!(env.S3_BUCKET && env.S3_ACCESS_KEY && env.S3_SECRET_KEY)) {
    logger.warn({ roomName }, "Recording requested but S3 storage is not configured; skipping egress");
    return null;
  }
  const output = new EncodedFileOutput({
    filepath: key,
    output: {
      case: "s3",
      value: new S3Upload({
        accessKey: env.S3_ACCESS_KEY,
        secret: env.S3_SECRET_KEY,
        bucket: env.S3_BUCKET,
        region: env.S3_REGION,
        endpoint: env.S3_ENDPOINT ?? "",
        forcePathStyle: env.S3_FORCE_PATH_STYLE,
      }),
    },
  });
  const info = await egressClient().startRoomCompositeEgress(roomName, { file: output }, { layout: "speaker" });
  return info.egressId;
}

export async function stopRecording(egressId: string) {
  if (!features.livekit) return;
  try {
    await egressClient().stopEgress(egressId);
  } catch (err) {
    logger.warn({ err, egressId }, "Could not stop egress (it may have finished already)");
  }
}

let receiver: WebhookReceiver | undefined;

export async function receiveWebhook(rawBody: string, authHeader?: string) {
  requireLiveKit();
  receiver ??= new WebhookReceiver(env.LIVEKIT_API_KEY!, env.LIVEKIT_API_SECRET!);
  return receiver.receive(rawBody, authHeader);
}
