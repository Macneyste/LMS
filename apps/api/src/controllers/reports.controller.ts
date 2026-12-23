import { REPORT_KINDS, reportExportQuery, reportQuery } from "@learnova/validation";
import { audit } from "../services/audit.service";
import { buildReport, toCsv, toPdf, toXlsx } from "../services/reports.service";
import { getSystemSettings } from "../services/settings.service";
import { createRoutes } from "../utils/router";

const r = createRoutes("/reports", "Reports");

const MIME = {
  csv: "text/csv; charset=utf-8",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pdf: "application/pdf",
} as const;

/** Download a report as PDF, Excel or CSV. Teachers only get data for their courses. */
r.get("/export", { summary: "Export a report", roles: ["ADMIN", "TEACHER"], query: reportExportQuery, binary: true }, async ({ query, user, res, req }) => {
  const { report: kind, format, ...filters } = query;
  const report = await buildReport(kind, user, filters);
  const settings = await getSystemSettings();
  const institution = settings.institution.name;
  const body = format === "csv" ? toCsv(report, user.timezone) : format === "xlsx" ? await toXlsx(report, user.timezone, institution) : await toPdf(report, user.timezone, institution);
  const filename = `learnova-${kind}-${report.generatedAt.toISOString().slice(0, 10)}.${format}`;
  await audit({ actorId: user.id, action: "report.exported", entityType: "Report", metadata: { kind, format, filters, rows: report.rows.length }, req });
  res.setHeader("Content-Type", MIME[format]);
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.setHeader("Cache-Control", "private, no-store");
  res.status(200).send(body);
});

for (const kind of REPORT_KINDS) {
  r.get(`/${kind}`, { summary: `${kind[0].toUpperCase()}${kind.slice(1)} report`, roles: kind === "teachers" ? ["ADMIN"] : ["ADMIN", "TEACHER"], query: reportQuery }, async ({ query, user }) => buildReport(kind, user, query));
}

export const reportsRouter = r.router;
