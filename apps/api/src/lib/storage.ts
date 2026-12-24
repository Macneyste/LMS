import { createHmac } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, rm, stat } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { pipeline } from "node:stream/promises";
import type { Readable } from "node:stream";
import { DeleteObjectCommand, GetObjectCommand, HeadBucketCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env, storageDriver } from "../config/env";
import { safeEqual } from "../utils/crypto";

/**
 * Object storage. Production uses an S3-compatible bucket (AWS S3, MinIO,
 * R2…) and short-lived pre-signed URLs. Without S3 credentials, development
 * falls back to the local disk under LOCAL_STORAGE_DIR, served through an
 * HMAC-signed, expiring API route. The bucket is never public.
 */

export interface SignedUrl {
  url: string;
  expiresAt: Date;
}

export interface StorageDriver {
  readonly name: "s3" | "local";
  putFile(key: string, path: string, mimeType: string, size: number): Promise<void>;
  signedUrl(key: string, opts: { fileId: string; filename: string; mimeType: string; inline: boolean }): Promise<SignedUrl>;
  remove(key: string): Promise<void>;
  check(): Promise<boolean>;
}

const contentDisposition = (filename: string, inline: boolean) =>
  `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(filename.replace(/[\r\n"]/g, ""))}`;

const s3Client = (endpoint: string | undefined) =>
  new S3Client({
    region: env.S3_REGION,
    endpoint: endpoint || undefined,
    forcePathStyle: env.S3_FORCE_PATH_STYLE,
    credentials: { accessKeyId: env.S3_ACCESS_KEY!, secretAccessKey: env.S3_SECRET_KEY! },
  });

class S3Storage implements StorageDriver {
  readonly name = "s3" as const;
  private client = s3Client(env.S3_ENDPOINT);
  /** Signs URLs for the host browsers reach; the signature covers the host name. */
  private signer = env.S3_PUBLIC_ENDPOINT ? s3Client(env.S3_PUBLIC_ENDPOINT) : this.client;

  async putFile(key: string, path: string, mimeType: string, size: number) {
    await this.client.send(new PutObjectCommand({ Bucket: env.S3_BUCKET, Key: key, Body: createReadStream(path), ContentType: mimeType, ContentLength: size, ServerSideEncryption: env.S3_ENDPOINT ? undefined : "AES256" }));
  }

  async signedUrl(key: string, opts: { filename: string; mimeType: string; inline: boolean }) {
    const ttl = env.SIGNED_URL_TTL_SECONDS;
    const url = await getSignedUrl(
      this.signer,
      new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: key, ResponseContentType: opts.mimeType, ResponseContentDisposition: contentDisposition(opts.filename, opts.inline) }),
      { expiresIn: ttl },
    );
    return { url, expiresAt: new Date(Date.now() + ttl * 1000) };
  }

  async remove(key: string) {
    await this.client.send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
  }

  async check() {
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: env.S3_BUCKET }));
      return true;
    } catch {
      return false;
    }
  }
}

const root = resolve(env.LOCAL_STORAGE_DIR);
const signingKey = createHmac("sha256", env.JWT_REFRESH_SECRET).update("learnova-local-storage").digest();

export function localSignature(fileId: string, expires: number, inline: boolean) {
  return createHmac("sha256", signingKey).update(`${fileId}:${expires}:${inline ? 1 : 0}`).digest("base64url");
}

export function verifyLocalSignature(fileId: string, expires: number, inline: boolean, sig: string) {
  if (!Number.isFinite(expires) || expires < Math.floor(Date.now() / 1000)) return false;
  return safeEqual(localSignature(fileId, expires, inline), sig);
}

/** Resolve a storage key inside the upload root, refusing path traversal. */
export function localPath(key: string) {
  const full = resolve(join(root, key));
  if (!full.startsWith(root + sep)) throw new Error("Invalid storage key");
  return full;
}

class LocalStorage implements StorageDriver {
  readonly name = "local" as const;

  async putFile(key: string, path: string) {
    const target = localPath(key);
    await mkdir(dirname(target), { recursive: true });
    await pipeline(createReadStream(path), createWriteStream(target, { flags: "wx" }));
  }

  async signedUrl(_key: string, opts: { fileId: string; inline: boolean }) {
    const ttl = env.SIGNED_URL_TTL_SECONDS;
    const expires = Math.floor(Date.now() / 1000) + ttl;
    const sig = localSignature(opts.fileId, expires, opts.inline);
    const url = `${env.API_URL}/api/v1/files/${opts.fileId}/raw?expires=${expires}&inline=${opts.inline ? 1 : 0}&sig=${sig}`;
    return { url, expiresAt: new Date(expires * 1000) };
  }

  async remove(key: string) {
    await rm(localPath(key), { force: true });
  }

  async check() {
    await mkdir(root, { recursive: true });
    return true;
  }
}

export const storage: StorageDriver = storageDriver === "s3" ? new S3Storage() : new LocalStorage();

export async function openLocal(key: string): Promise<{ stream: Readable; size: number }> {
  const path = localPath(key);
  const s = await stat(path);
  return { stream: createReadStream(path), size: s.size };
}

export { contentDisposition };
