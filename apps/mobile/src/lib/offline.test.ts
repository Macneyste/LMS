import { File } from "expo-file-system";
import { api } from "./api";
import { listDownloads, openDownload, removeDownload, safeFileName, saveForOffline } from "./offline";

jest.mock("expo-sharing", () => ({ isAvailableAsync: jest.fn(async () => true), shareAsync: jest.fn(async () => undefined) }));

// A small in-memory stand-in for the native file system.
jest.mock("expo-file-system", () => {
  const files = new Map<string, string>();
  const dirs = new Set<string>();
  const join = (...parts: unknown[]) => parts.map((p) => (typeof p === "string" ? p : (p as { uri: string }).uri)).join("/").replace(/([^:])\/+/g, "$1/");
  class Directory {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = join(...parts);
    }
    get exists() {
      return dirs.has(this.uri);
    }
    create() {
      dirs.add(this.uri);
    }
    delete() {
      for (const key of [...files.keys()]) if (key.startsWith(`${this.uri}/`)) files.delete(key);
      dirs.delete(this.uri);
    }
  }
  class File {
    static previewed: string[] = [];
    static downloadFileAsync = jest.fn(async (_url: string, target: File) => {
      files.set(target.uri, "x".repeat(2048));
      return target;
    });
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = join(...parts);
    }
    get exists() {
      return files.has(this.uri);
    }
    get size() {
      return files.get(this.uri)?.length ?? null;
    }
    create() {
      files.set(this.uri, "");
    }
    write(text: string) {
      files.set(this.uri, text);
    }
    async text() {
      return files.get(this.uri) ?? "";
    }
    async canPreview() {
      return true;
    }
    async preview() {
      File.previewed.push(this.uri);
    }
  }
  return { File, Directory, Paths: { document: "file:///docs" }, __files: files };
});

const fs = jest.requireMock("expo-file-system") as { __files: Map<string, string>; File: { previewed: string[]; downloadFileAsync: jest.Mock } };
const notes = { fileId: "f1", title: "Week 3 notes", courseTitle: "Data Structures", name: "week 3 notes.pdf", mimeType: "application/pdf", size: 1000 };

beforeEach(() => {
  fs.__files.clear();
  fs.File.previewed.length = 0;
  jest.spyOn(api.files, "signedUrl").mockResolvedValue({ url: "https://files.example/signed", expiresAt: "2026-12-24T00:05:00.000Z" });
});

afterEach(() => jest.restoreAllMocks());

describe("offline downloads", () => {
  it("never lets a file name leave its folder", () => {
    expect(safeFileName("../../secret.txt")).toBe("secret.txt");
    expect(safeFileName("C:\\Users\\me\\notes.pdf")).toBe("notes.pdf");
    expect(safeFileName("week 3 notes..pdf")).toBe("week_3_notes.pdf");
    expect(safeFileName("..")).toBe("file");
    expect(safeFileName("")).toBe("file");
  });

  it("downloads through a signed link and lists the saved file", async () => {
    const saved = await saveForOffline(notes);
    expect(api.files.signedUrl).toHaveBeenCalledWith("f1", true);
    expect(fs.File.downloadFileAsync).toHaveBeenCalledWith("https://files.example/signed", expect.any(File), { idempotent: true });
    expect(saved.size).toBe(2048);

    const list = await listDownloads();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ fileId: "f1", title: "Week 3 notes", courseTitle: "Data Structures" });
  });

  it("opens a saved file without the network", async () => {
    const saved = await saveForOffline(notes);
    jest.mocked(api.files.signedUrl).mockClear();
    await openDownload(saved);
    expect(fs.File.previewed[0]).toContain("/f1/week_3_notes.pdf");
    expect(api.files.signedUrl).not.toHaveBeenCalled();
  });

  it("keeps one entry per file when it is saved again", async () => {
    await saveForOffline(notes);
    await saveForOffline({ ...notes, title: "Week 3 notes (updated)" });
    const list = await listDownloads();
    expect(list).toHaveLength(1);
    expect(list[0].title).toBe("Week 3 notes (updated)");
  });

  it("removes the file and its entry", async () => {
    await saveForOffline(notes);
    await removeDownload("f1");
    expect(await listDownloads()).toEqual([]);
    expect([...fs.__files.keys()].some((k) => k.includes("/f1/"))).toBe(false);
  });

  it("drops entries whose file has gone", async () => {
    await saveForOffline(notes);
    for (const key of [...fs.__files.keys()]) if (key.endsWith(".pdf")) fs.__files.delete(key);
    expect(await listDownloads()).toEqual([]);
  });
});
