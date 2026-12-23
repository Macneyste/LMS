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

export function ResourceIcon({ type, className }: { type: string; className?: string }) {
  const { Icon, cls } = map[(type in map ? type : "file") as keyof typeof map];
  return (
    <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", cls, className)}>
      <Icon className="h-5 w-5" />
    </span>
  );
}

export function resourceTypeLabel(type: string) {
  return { pdf: "PDF", document: "Document", video: "Video", image: "Image", slides: "Slides", sheet: "Spreadsheet", archive: "Archive", link: "Link" }[type] ?? "File";
}
