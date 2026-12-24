import { Directory, File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { api } from "./api";
import { API_BASE } from "./config";
import { tokenStore } from "./tokens";

export const REPORTS = [
  { kind: "students", label: "Students" },
  { kind: "courses", label: "Courses" },
  { kind: "attendance", label: "Attendance" },
  { kind: "grades", label: "Grades" },
  { kind: "assignments", label: "Assignments" },
  { kind: "progress", label: "Progress" },
  { kind: "teachers", label: "Teachers" },
] as const;

export type ReportKind = (typeof REPORTS)[number]["kind"];
export type ExportFormat = "pdf" | "xlsx" | "csv";

const MIME: Record<ExportFormat, string> = {
  pdf: "application/pdf",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv",
};

/**
 * Download an export into the app's cache and hand it to the share sheet.
 * The API builds the file and checks the role; the app only passes its own session.
 */
export async function shareReport(kind: ReportKind, format: ExportFormat) {
  // A cheap authenticated call refreshes the access token first if it has expired.
  await api.auth.me();
  const token = await tokenStore.getAccessToken();
  if (!token) throw new Error("Sign in again to export reports.");

  const dir = new Directory(Paths.cache, "reports");
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const target = new File(dir, `learnova-${kind}-${new Date().toISOString().slice(0, 10)}.${format}`);
  const url = api.reports.exportUrl(API_BASE, { report: kind, format });
  await File.downloadFileAsync(url, target, { headers: { Authorization: `Bearer ${token}` }, idempotent: true });

  if (!(await Sharing.isAvailableAsync())) throw new Error("Sharing is not available on this device.");
  await Sharing.shareAsync(target.uri, { mimeType: MIME[format], dialogTitle: `Learnova ${kind} report` });
}
