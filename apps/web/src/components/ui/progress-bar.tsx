import { clampPercent, cn } from "@/lib/utils";

export function ProgressBar({
  value,
  className,
  barClassName,
  label,
  size = "sm",
}: {
  value: number;
  className?: string;
  barClassName?: string;
  label?: string;
  size?: "xs" | "sm" | "md";
}) {
  const pct = clampPercent(value);
  const heights = { xs: "h-1", sm: "h-1.5", md: "h-2" };
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      aria-label={label}
      className={cn("w-full overflow-hidden rounded-full bg-primary-light", heights[size], className)}
    >
      <div
        className={cn("h-full rounded-full bg-primary transition-[width] duration-500", barClassName)}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
