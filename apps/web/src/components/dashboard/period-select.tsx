import { useSearchParams } from "react-router";
import { ChevronDown } from "lucide-react";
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
  const [, setParams] = useSearchParams();

  return (
    <label className={cn("relative inline-flex items-center", className)}>
      <span className="sr-only">Period</span>
      <select
        value={value}
        onChange={(event) => {
          const next = event.target.value;
          setParams(
            (current) => {
              const params = new URLSearchParams(current);
              params.set(param, next);
              return params;
            },
            { replace: true, preventScrollReset: true },
          );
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

/** Reads a period from the URL, falling back to the first allowed value. */
export function usePeriod<T extends string>(param: string, options: { value: T }[]): T {
  const [params] = useSearchParams();
  const raw = params.get(param);
  return (options.find((o) => o.value === raw)?.value ?? options[0]!.value) as T;
}
