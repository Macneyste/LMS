import type { ReactNode } from "react";
import { clampPercent, cn } from "@/lib/utils";

function polar(cx: number, cy: number, r: number, angle: number) {
  const rad = (angle * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function arcPath(cx: number, cy: number, r: number, start: number, sweep: number) {
  const a = polar(cx, cy, r, start);
  const b = polar(cx, cy, r, start + sweep);
  const large = sweep > 180 ? 1 : 0;
  return `M ${a.x.toFixed(2)} ${a.y.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
}

/**
 * Partially open circular gauge with rounded stroke ends.
 * `sweep` 270 → opening at the bottom (Learning Progress);
 * `sweep` 180 → semicircle (Progress screen).
 */
export function ArcGauge({
  value,
  id,
  sweep = 270,
  strokeWidth = 14,
  colors = ["#8B7CF6", "#6C5CE7", "#5146E5"],
  trackColor = "#F0EEFF",
  className,
  children,
  label,
}: {
  value: number;
  id: string;
  sweep?: number;
  strokeWidth?: number;
  colors?: string[];
  trackColor?: string;
  className?: string;
  children?: ReactNode;
  label?: string;
}) {
  const pct = clampPercent(value);
  const size = 200;
  const r = size / 2 - strokeWidth / 2 - 2;
  const start = 90 + (360 - sweep) / 2;
  const d = arcPath(size / 2, size / 2, r, start, sweep);
  // For semicircles only the top half of the viewBox is needed.
  const viewHeight = sweep <= 180 ? size / 2 + strokeWidth / 2 + 4 : size;

  return (
    <div className={cn("relative", className)} role="img" aria-label={label ?? `${pct}%`}>
      <svg viewBox={`0 0 ${size} ${viewHeight}`} className="h-full w-full overflow-visible">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2={size} y2="0" gradientUnits="userSpaceOnUse">
            {colors.map((color, index) => (
              <stop key={color + index} offset={colors.length === 1 ? 0 : index / (colors.length - 1)} stopColor={color} />
            ))}
          </linearGradient>
        </defs>
        <path d={d} stroke={trackColor} strokeWidth={strokeWidth} strokeLinecap="round" fill="none" />
        {pct > 0 ? (
          <path
            d={d}
            stroke={`url(#${id})`}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            fill="none"
            pathLength={100}
            strokeDasharray={`${pct} 100`}
            className="transition-[stroke-dasharray] duration-700"
          />
        ) : null}
      </svg>
      {children ? <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div> : null}
    </div>
  );
}

/** Full circular progress ring (Attendance). */
export function RingProgress({
  value,
  strokeWidth = 12,
  color = "#65C69A",
  trackColor = "#EAF7F1",
  className,
  children,
  label,
}: {
  value: number;
  strokeWidth?: number;
  color?: string;
  trackColor?: string;
  className?: string;
  children?: ReactNode;
  label?: string;
}) {
  const pct = clampPercent(value);
  const size = 160;
  const r = size / 2 - strokeWidth / 2 - 1;
  return (
    <div className={cn("relative", className)} role="img" aria-label={label ?? `${pct}%`}>
      <svg viewBox={`0 0 ${size} ${size}`} className="h-full w-full -rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke={trackColor} strokeWidth={strokeWidth} fill="none" />
        {pct > 0 ? (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            fill="none"
            pathLength={100}
            strokeDasharray={`${pct} 100`}
            className="transition-[stroke-dasharray] duration-700"
          />
        ) : null}
      </svg>
      {children ? <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div> : null}
    </div>
  );
}
