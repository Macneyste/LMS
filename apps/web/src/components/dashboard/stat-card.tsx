import { Link } from "react-router";
import type { ReactNode } from "react";
import { IconBox } from "@/components/ui/icon-box";

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone,
  href,
}: {
  label: string;
  value: ReactNode;
  hint: string;
  icon: ReactNode;
  tone: "purple" | "blue" | "orange" | "green" | "red";
  href?: string;
}) {
  const body = (
    <div className="flex h-full items-center gap-4 rounded-card border border-line/70 bg-card p-5 shadow-card transition-shadow hover:shadow-pop">
      <IconBox tone={tone} size="lg">
        {icon}
      </IconBox>
      <div className="min-w-0">
        <p className="truncate text-[13px] font-medium text-muted">{label}</p>
        <p className="mt-0.5 text-[26px] font-bold leading-tight tracking-tight text-ink">{value}</p>
        <p className="truncate text-xs text-muted">{hint}</p>
      </div>
    </div>
  );
  return href ? (
    <Link to={href} className="block h-full rounded-card focus-visible:outline-offset-4">
      {body}
    </Link>
  ) : (
    body
  );
}
