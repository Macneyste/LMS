import { Link } from "react-router";
import { cn } from "@/lib/utils";

export interface TabItem {
  label: string;
  href: string;
  active: boolean;
  count?: number;
}

/** Pill tabs driven by URL state — selected tab uses the purple rounded background. */
export function TabLinks({ tabs, className, full }: { tabs: TabItem[]; className?: string; full?: boolean }) {
  return (
    <nav
      aria-label="Tabs"
      className={cn("inline-flex gap-1 rounded-[14px] border border-line bg-card p-1", full && "flex w-full", className)}
    >
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          to={tab.href}
          preventScrollReset
          aria-current={tab.active ? "page" : undefined}
          className={cn(
            "inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] px-4 text-[13px] font-semibold transition-colors",
            full && "flex-1",
            tab.active ? "bg-primary text-white shadow-[0_6px_14px_-6px_rgb(108_92_231/0.7)]" : "text-muted hover:text-ink",
          )}
        >
          {tab.label}
          {tab.count != null ? (
            <span className={cn("rounded-full px-1.5 text-[11px]", tab.active ? "bg-white/20" : "bg-primary-light text-primary")}>
              {tab.count}
            </span>
          ) : null}
        </Link>
      ))}
    </nav>
  );
}
