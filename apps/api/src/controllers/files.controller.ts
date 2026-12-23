import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { open, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import type { NextFunction, Request, Response } from "express";
import { fileTypeFromFile } from "file-type";
import multer from "multer";
import { z } from "zod";
import { UPLOAD_RULES } from "@learnova/constants";
import { logger } from "../config/logger";
import type { File as StoredFile } from "../generated/prisma/client";
import { scanFile } from "../lib/antivirus";
import { prisma } from "../lib/prisma";
import { contentDisposition, openLocal, storage, verifyLocalSignature } from "../lib/storage";
import { uploadLimiter } from "../middleware/rate-limit";
import { assertCourseAccess, canAccessStudent } from "../services/access.service";
import type { AuthUser } from "../types/express";
import { ApiError } from "../utils/http";
import { createRoutes, parseOrThrow } from "../utils/router";

type Purpose = keyof typeof UPLOAD_RULES;
const PURPOSES = Object.keys(UPLOAD_RULES) as [Purpose, ...Purpose[]];

/** Students may upload only these purposes; course material uploads are staff-only. */
const STUDENT_PURPOSES: Purpose[] = ["AVATAR", "SUBMISSION_ATTACHMENT", "MESSAGE_ATTACHMENT"];

const uploadQuery = z.object({ purpose: z.enum(PURPOSES), courseId: z.uuid().optional() });

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "application/pdf": "pdf",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.ms-powerpoint": "ppt",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  "application/vnd.ms-excel": "xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "text/csv": "csv",
  "text/plain": "txt",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
  "application/zip": "zip",
};

const LEGACY_OFFICE = new Set(["application/msword", "application/vnd.ms-powerpoint", "application/vnd.ms-excel"]);

/** Per-request multer so the size limit follows the upload purpose. */
function receiveUpload(req: Request, res: Response, next: NextFunction) {
  try {
    const { purpose } = parseOrThrow(uploadQuery, req.query);
    multer({ dest: tmpdir(), limits: { fileSize: UPLOAD_RULES[purpose].maxBytes, files: 1, fields: 5 } }).single("file")(req, res, next);
  } catch (err) {
    next(err);
  }
}

async function looksLikeText(path: string) {
  const handle = await open(path, "r");
  try {
    const buf = Buffer.alloc(8192);
    const { bytesRead } = await handle.read(buf, 0, buf.length, 0);
    const sample = buf.subarray(0, bytesRead);
    if (sample.includes(0)) return false;
    return !new TextDecoder("utf-8", { fatal: false }).decode(sample).includes("\uFFFD");
  } finally {
    await handle.close();
  }
}

/** Determine the real type from the file's bytes; the client's claim is only a hint. */
async function detectMime(path: string, claimed: string, allowed: readonly string[]): Promise<string | null> {
  const detected = await fileTypeFromFile(path);
  if (detected) {
    if (allowed.includes(detected.mime)) return detected.mime;
    if (detected.mime === "application/x-cfb" && LEGACY_OFFICE.has(claimed) && allowed.includes(claimed)) return claimed;
    return null;
  }
  if ((claimed === "text/plain" || claimed === "text/csv") && allowed.includes(claimed) && (await looksLikeText(path))) return claimed;
  return null;
}

async function sha256File(path: string) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest("hex");
}

/**
 * Who may read a stored file: its owner, administrators, and people who can
 * see the record it is attached to (lesson, assignment, submission, message,
 * resource or recording).
 */
async function assertFileAccess(user: AuthUser, file: StoredFile) {
  if (file.deletedAt) throw ApiError.notFound("File");
  if (user.role === "ADMIN" || file.ownerId === user.id) return;
  if (file.scanStatus === "INFECTED") throw ApiError.notFound("File");
  if (file.purpose === "AVATAR" || file.purpose === "COURSE_THUMBNAIL") return;

  const [lessons, assignmentLinks, submissionLinks, messageLinks, resources, recordings] = await Promise.all([
    prisma.lesson.findMany({ where: { OR: [{ videoFileId: file.id }, { resources: { some: { fileId: file.id } } }] }, select: { published: true, module: { select: { courseId: true, published: true } } } }),
    prisma.assignmentAttachment.findMany({ where: { fileId: file.id }, select: { assignment: { select: { courseId: true, status: true } } } }),
    prisma.submissionAttachment.findMany({ where: { fileId: file.id }, select: { submission: { select: { studentId: true, assignment: { select: { courseId: true } } } } } }),
    prisma.messageAttachment.findMany({ where: { fileId: file.id }, select: { message: { select: { conversationId: true } } } }),
    prisma.resource.findMany({ where: { fileId: file.id }, select: { courseId: true } }),
    prisma.classRecording.findMany({ where: { fileId: file.id }, select: { status: true, liveClass: { select: { courseId: true } } } }),
  ]);

  const canView = async (courseId: string, mode: "view" | "manage" = "view") => {
    try {
      await assertCourseAccess(user, courseId, mode);
      return true;
    } catch {
      return false;
    }
  };
  const student = user.role === "STUDENT";

  for (const l of lessons) if ((!student || (l.published && l.module.published)) && (await canView(l.module.courseId))) return;
  for (const a of assignmentLinks) if ((!student || a.assignment.status !== "DRAFT") && (await canView(a.assignment.courseId))) return;
  for (const s of submissionLinks) {
    if (s.submission.studentId === user.id) return;
    if (!student && (await canView(s.submission.assignment.courseId, "manage"))) return;
  }
  for (const m of messageLinks) {
    if (await prisma.conversationParticipant.count({ where: { conversationId: m.message.conversationId, userId: user.id } })) return;
  }
  for (const r of resources) if (!r.courseId || (await canView(r.courseId))) return;
  for (const r of recordings) if ((!student || r.status === "PUBLISHED") && (await canView(r.liveClass.courseId))) return;
  if (file.courseId && !student && (await canView(file.courseId, "manage"))) return;
  if (file.ownerId && !student && (await canAccessStudent(user, file.ownerId))) {
    // Staff can read files a student uploaded for their course work (e.g. a draft attachment).
    if (file.purpose === "SUBMISSION_ATTACHMENT") return;
  }
  throw ApiError.notFound("File");
}

const serialize = (f: StoredFile) => ({
  id: f.id,
  purpose: f.purpose,
  originalName: f.originalName,
  mimeType: f.mimeType,
  size: f.size,
  scanStatus: f.scanStatus,
  createdAt: f.createdAt,
  url: `/files/${f.id}/content`,
});

const r = createRoutes("/files", "Files");

r.post(
  "/",
  {
    summary: "Upload a file (multipart field `file`, `purpose` in the query)",
    query: uploadQuery,
    multipart: true,
    use: [uploadLimiter, receiveUpload],
  },
  async ({ query, user, req }) => {
    const upload = req.file;
    if (!upload) throw ApiError.validation({ fields: { file: "Choose a file to upload" } });
    try {
      if (user.role === "STUDENT" && !STUDENT_PURPOSES.includes(query.purpose)) throw ApiError.forbidden("You cannot upload this kind of file");
      if (query.courseId) await assertCourseAccess(user, query.courseId, user.role === "STUDENT" ? "view" : "manage");
      const rule = UPLOAD_RULES[query.purpose];
      const mimeType = await detectMime(upload.path, upload.mimetype, rule.mime);
      if (!mimeType) throw ApiError.validation({ fields: { file: "This file type is not allowed here" } });

      const scan = await scanFile(upload.path).catch((err) => {
        logger.error({ err }, "Antivirus scan failed");
        throw ApiError.unavailable("Files cannot be scanned right now. Please try again shortly.");
      });
      if (scan === "INFECTED") throw ApiError.validation({ fields: { file: "This file was blocked by the virus scanner" } });

      const now = new Date();
      const key = `${query.purpose.toLowerCase()}/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${randomUUID()}.${EXTENSIONS[mimeType] ?? "bin"}`;
      const checksum = await sha256File(upload.path);
      await storage.putFile(key, upload.path, mimeType, upload.size);
      const originalName = (upload.originalname || "file").replace(/[\\/\r\n\0]/g, "_").slice(0, 255);
      const file = await prisma.file.create({
        data: { ownerId: user.id, courseId: query.courseId ?? null, purpose: query.purpose, storageKey: key, originalName, mimeType, size: upload.size, checksum, scanStatus: scan },
      });
      return serialize(file);
    } finally {
      await rm(upload.path, { force: true });
    }
  },
);

r.get("/:id", { summary: "File metadata" }, async ({ params, user }) => {
  const file = await prisma.file.findUnique({ where: { id: params.id } });
  if (!file) throw ApiError.notFound("File");
  await assertFileAccess(user, file);
  return serialize(file);
});

const contentQuery = z.object({ download: z.enum(["0", "1"]).optional() });

r.get("/:id/url", { summary: "A short-lived signed URL for the file (mobile clients)", query: contentQuery }, async ({ params, query, user }) => {
  const file = await prisma.file.findUnique({ where: { id: params.id } });
  if (!file) throw ApiError.notFound("File");
  await assertFileAccess(user, file);
  return storage.signedUrl(file.storageKey, { fileId: file.id, filename: file.originalName, mimeType: file.mimeType, inline: query.download !== "1" });
});

r.get("/:id/content", { summary: "Redirect to a short-lived signed URL for the file", query: contentQuery, binary: true }, async ({ params, query, user, res }) => {
  const file = await prisma.file.findUnique({ where: { id: params.id } });
  if (!file) throw ApiError.notFound("File");
  await assertFileAccess(user, file);
  const signed = await storage.signedUrl(file.storageKey, { fileId: file.id, filename: file.originalName, mimeType: file.mimeType, inline: query.download !== "1" });
  res.setHeader("Cache-Control", "private, no-store");
  res.redirect(302, signed.url);
});

/** Local-disk driver only: serves the bytes behind an HMAC-signed, expiring link. */
r.get(
  "/:id/raw",
  { summary: "Signed file download (local storage driver)", isPublic: true, binary: true, query: z.object({ expires: z.coerce.number().int(), inline: z.enum(["0", "1"]), sig: z.string().max(100) }) },
  async ({ params, query, res }) => {
    if (storage.name !== "local") throw ApiError.notFound("File");
    const inline = query.inline === "1";
    if (!verifyLocalSignature(params.id, query.expires, inline, query.sig)) throw ApiError.forbidden("This link has expired");
    const file = await prisma.file.findUnique({ where: { id: params.id } });
    if (!file || file.deletedAt || file.scanStatus === "INFECTED") throw ApiError.notFound("File");
    const { stream, size } = await openLocal(file.storageKey);
    res.setHeader("Content-Type", file.mimeType);
    res.setHeader("Content-Length", String(size));
    res.setHeader("Content-Disposition", contentDisposition(file.originalName, inline));
    res.setHeader("Cache-Control", "private, max-age=300");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'none'; media-src 'self'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
    stream.pipe(res);
    await new Promise<void>((resolve, reject) => {
      stream.on("end", resolve);
      stream.on("error", reject);
    });
  },
);

r.delete("/:id", { summary: "Delete a file you uploaded" }, async ({ params, user }) => {
  const file = await prisma.file.findUnique({ where: { id: params.id } });
  if (!file || file.deletedAt) throw ApiError.notFound("File");
  if (file.ownerId !== user.id && user.role !== "ADMIN") throw ApiError.forbidden();
  const inUse = await prisma.submissionAttachment.count({ where: { fileId: file.id, submission: { status: { in: ["SUBMITTED", "GRADED"] } } } });
  if (inUse) throw ApiError.conflict("This file is part of a submitted assignment and is kept with the student's work");
  await prisma.file.update({ where: { id: file.id }, data: { deletedAt: new Date() } });
  return undefined;
});

export const filesRouter = r.router;
