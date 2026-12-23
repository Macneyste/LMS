import { Link } from "react-router";
import { cn } from "@/lib/utils";

export function LogoMark({ size = 36, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden
      className={cn("shrink-0", className)}
    >
      <defs>
        <linearGradient id="learnova-mark" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop stopColor="#8B7CF6" />
          <stop offset="0.5" stopColor="#6C5CE7" />
          <stop offset="1" stopColor="#5146E5" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="11" fill="url(#learnova-mark)" />
      <path d="M20 10.5 7.5 16.4 20 22.3l12.5-5.9L20 10.5Z" fill="#fff" />
      <path
        d="M12.4 19.6v5.1c0 2.2 3.4 4 7.6 4s7.6-1.8 7.6-4v-5.1L20 23.2l-7.6-3.6Z"
        fill="#fff"
        fillOpacity=".88"
      />
      <path d="M31 17.2v6.2" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="31" cy="24.6" r="1.4" fill="#fff" />
    </svg>
  );
}

export function Logo({ href = "/", compact, className }: { href?: string; compact?: boolean; className?: string }) {
  return (
    <Link to={href} className={cn("flex items-center gap-2.5", className)} aria-label="Learnova home">
      <LogoMark />
      {compact ? null : <span className="text-xl font-bold tracking-tight text-ink">Learnova</span>}
    </Link>
  );
}
