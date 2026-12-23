"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { useTransition } from "react";
import { cn } from "@/lib/utils";

/** Small dropdown that stores the chosen chart period in the URL. */
export function PeriodSelect({
  param,
  value,
  options,
  className,
}: {
  param: string;
  value: string;
  options: { value: string; label: string }[];
  className?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();

  return (
    <label className={cn("relative inline-flex items-center", pending && "opacity-60", className)}>
      <span className="sr-only">Period</span>
      <select
        value={value}
        onChange={(event) => {
          const next = new URLSearchParams(params.toString());
          next.set(param, event.target.value);
          start(() => router.replace(`${pathname}?${next.toString()}`, { scroll: false }));
        }}
        className="h-8 cursor-pointer appearance-none rounded-lg border border-line bg-card pl-3 pr-8 text-xs font-medium text-ink-soft outline-none hover:border-line-strong focus:border-primary"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-muted" />
    </label>
  );
}
