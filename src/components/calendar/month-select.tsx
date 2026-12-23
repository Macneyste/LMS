"use client";

import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";

export function MonthSelect({
  value,
  options,
  basePath,
}: {
  value: string;
  options: { value: string; label: string }[];
  basePath: string;
}) {
  const router = useRouter();
  return (
    <label className="relative inline-flex items-center">
      <span className="sr-only">Month</span>
      <select
        value={value}
        onChange={(event) => router.push(`${basePath}?month=${event.target.value}`, { scroll: false })}
        className="cursor-pointer appearance-none bg-transparent pr-7 text-base font-semibold text-ink outline-none"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-0 h-4 w-4 text-muted" />
    </label>
  );
}
