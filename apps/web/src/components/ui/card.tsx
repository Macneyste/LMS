import { Link } from "react-router";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Card({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("rounded-card border border-line/70 bg-card shadow-card", className)}
      {...props}
    />
  );
}

export function CardHeader({
  title,
  icon,
  action,
  className,
}: {
  title: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center justify-between gap-3", className)}>
      <div className="flex min-w-0 items-center gap-2.5">
        {icon ? <span className="text-primary [&>svg]:h-[18px] [&>svg]:w-[18px]">{icon}</span> : null}
        <h2 className="truncate text-[15px] font-semibold text-ink">{title}</h2>
      </div>
      {action}
    </div>
  );
}

export function ViewAllLink({ href, label = "View All" }: { href: string; label?: string }) {
  return (
    <Link
      to={href}
      className="shrink-0 text-[13px] font-medium text-primary hover:text-primary-600 hover:underline underline-offset-4"
    >
      {label}
    </Link>
  );
}
