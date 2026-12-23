import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type Tone = "purple" | "blue" | "green" | "orange" | "red" | "gray";

const tones: Record<Tone, string> = {
  purple: "bg-primary-light text-primary",
  blue: "bg-info-light text-info-600",
  green: "bg-success-light text-success-600",
  orange: "bg-warning-light text-warning-600",
  red: "bg-danger-light text-danger-600",
  gray: "bg-[#f1f1f7] text-muted",
};

export function Badge({ tone = "purple", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold", tones[tone], className)}>
      {children}
    </span>
  );
}

/** Small coloured dot + label, e.g. the green “Live Class” indicator. */
export function StatusDot({
  tone = "green",
  children,
  pulse,
  className,
}: {
  tone?: Exclude<Tone, "gray"> | "gray";
  children: ReactNode;
  pulse?: boolean;
  className?: string;
}) {
  const dot: Record<Tone, string> = {
    purple: "bg-primary",
    blue: "bg-info",
    green: "bg-success",
    orange: "bg-warning",
    red: "bg-danger",
    gray: "bg-muted-light",
  };
  const text: Record<Tone, string> = {
    purple: "text-primary",
    blue: "text-info-600",
    green: "text-success-600",
    orange: "text-warning-600",
    red: "text-danger",
    gray: "text-muted",
  };
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium", text[tone], className)}>
      <span className="relative flex h-1.5 w-1.5">
        {pulse ? <span className={cn("absolute inline-flex h-full w-full animate-ping rounded-full opacity-60", dot[tone])} /> : null}
        <span className={cn("relative inline-flex h-1.5 w-1.5 rounded-full", dot[tone])} />
      </span>
      {children}
    </span>
  );
}
