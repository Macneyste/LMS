import type { ReactNode } from "react";
import { cn, toneOf } from "@/lib/utils";

/** Soft pastel square that holds an outline icon. */
export function IconBox({
  tone = "purple",
  size = "md",
  children,
  className,
}: {
  tone?: string;
  size?: "sm" | "md" | "lg";
  children: ReactNode;
  className?: string;
}) {
  const t = toneOf(tone);
  const sizes = {
    sm: "h-9 w-9 rounded-[10px] [&>svg]:h-[18px] [&>svg]:w-[18px]",
    md: "h-11 w-11 rounded-xl [&>svg]:h-5 [&>svg]:w-5",
    lg: "h-12 w-12 rounded-[14px] [&>svg]:h-[22px] [&>svg]:w-[22px]",
  };
  return (
    <span className={cn("inline-flex shrink-0 items-center justify-center", t.bg, t.text, sizes[size], className)}>
      {children}
    </span>
  );
}
