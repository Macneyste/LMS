import { Directory, File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { queryClient } from "./query";

/**
 * Offline copies of course files. They live in the app's private document
 * folder (removed with the app, never visible to other apps) with a small
 * JSON index holding the titles shown in the Downloads screen.
 */
export interface Download {
  fileId: string;
  title: string;
  courseTitle: string | null;
  name: string;
  mimeType: string;
  size: number;
  savedAt: string;
}

const KEY = ["downloads"] as const;

function root() {
  const dir = new Directory(Paths.document, "downloads");
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

function indexFile() {
  return new File(root(), "index.json");
}

/** The base name only, with letters, digits, single dots, dashes and underscores. */
export function safeFileName(name: string) {
  const base = name.split(/[\\/]/).pop() ?? "";
  const cleaned = base.replace(/[^\w.-]+/g, "_").replace(/\.{2,}/g, ".").replace(/^\.+/, "").slice(0, 120);
  return cleaned || "file";
}

function fileFor(entry: Pick<Download, "fileId" | "name">) {
  return new File(root(), entry.fileId, safeFileName(entry.name));
}

async function readIndex(): Promise<Download[]> {
  const file = indexFile();
  if (!file.exists) return [];
  try {
    const parsed = JSON.parse(await file.text()) as Download[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeIndex(entries: Download[]) {
  const file = indexFile();
  if (!file.exists) file.create();
  file.write(JSON.stringify(entries));
}

/** Saved files that are still on the device, newest first. */
export async function listDownloads(): Promise<Download[]> {
  const entries = await readIndex();
  const present = entries.filter((e) => fileFor(e).exists);
  if (present.length !== entries.length) writeIndex(present);
  return present.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

/** Download a course file through a short-lived signed URL and remember it. */
export async function saveForOffline(resource: { fileId: string; title: string; courseTitle?: string | null; name: string; mimeType: string; size: number }) {
  const { url } = await api.files.signedUrl(resource.fileId, true);
  const folder = new Directory(root(), resource.fileId);
  if (!folder.exists) folder.create({ intermediates: true, idempotent: true });
  const target = fileFor({ fileId: resource.fileId, name: resource.name });
  await File.downloadFileAsync(url, target, { idempotent: true });

  const entry: Download = {
    fileId: resource.fileId,
    title: resource.title,
    courseTitle: resource.courseTitle ?? null,
    name: resource.name,
    mimeType: resource.mimeType,
    size: target.size ?? resource.size,
    savedAt: new Date().toISOString(),
  };
  writeIndex([entry, ...(await readIndex()).filter((e) => e.fileId !== entry.fileId)]);
  await queryClient.invalidateQueries({ queryKey: KEY });
  return entry;
}

/** Open a saved file with the system viewer; no network needed. */
export async function openDownload(entry: Download) {
  const file = fileFor(entry);
  if (!file.exists) throw new Error("This file is no longer on your device. Download it again.");
  if (await file.canPreview()) return file.preview();
  if (await Sharing.isAvailableAsync()) return Sharing.shareAsync(file.uri, { mimeType: entry.mimeType, dialogTitle: entry.title });
  throw new Error("No app on this device can open this file.");
}

export async function removeDownload(fileId: string) {
  const folder = new Directory(root(), fileId);
  if (folder.exists) folder.delete();
  writeIndex((await readIndex()).filter((e) => e.fileId !== fileId));
  await queryClient.invalidateQueries({ queryKey: KEY });
}

export function useDownloads() {
  return useQuery({ queryKey: KEY, queryFn: listDownloads, staleTime: Infinity });
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
