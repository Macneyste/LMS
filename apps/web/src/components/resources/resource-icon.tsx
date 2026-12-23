import { Archive, File, FileImage, FileSpreadsheet, FileText, FileVideo, Link2, Presentation } from "lucide-react";
import { cn } from "@/lib/utils";

const map = {
  pdf: { Icon: FileText, cls: "bg-danger-light text-danger" },
  document: { Icon: FileText, cls: "bg-info-light text-info" },
  video: { Icon: FileVideo, cls: "bg-primary-light text-primary" },
  image: { Icon: FileImage, cls: "bg-success-light text-success-600" },
  slides: { Icon: Presentation, cls: "bg-warning-light text-warning-600" },
  sheet: { Icon: FileSpreadsheet, cls: "bg-success-light text-success-600" },
  archive: { Icon: Archive, cls: "bg-warning-light text-warning-600" },
  link: { Icon: Link2, cls: "bg-info-light text-info" },
  file: { Icon: File, cls: "bg-primary-light text-primary" },
} as const;

/** API resource types (DOCUMENT, PRESENTATION…) and file mime types map onto the icon set. */
export function resourceKind(type: string, mimeType?: string | null): keyof typeof map {
  if (mimeType === "application/pdf") return "pdf";
  const t = type.toUpperCase();
  const byType: Record<string, keyof typeof map> = { DOCUMENT: "document", PRESENTATION: "slides", SPREADSHEET: "sheet", IMAGE: "image", VIDEO: "video", LINK: "link", OTHER: "file" };
  if (mimeType?.includes("zip")) return "archive";
  return byType[t] ?? ((type in map ? type : "file") as keyof typeof map);
}

export function ResourceIcon({ type, mimeType, className }: { type: string; mimeType?: string | null; className?: string }) {
  const { Icon, cls } = map[resourceKind(type, mimeType)];
  return (
    <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", cls, className)}>
      <Icon className="h-5 w-5" />
    </span>
  );
}

export function resourceTypeLabel(type: string, mimeType?: string | null) {
  return ({ pdf: "PDF", document: "Document", video: "Video", image: "Image", slides: "Slides", sheet: "Spreadsheet", archive: "Archive", link: "Link" } as Record<string, string>)[resourceKind(type, mimeType)] ?? "File";
}
