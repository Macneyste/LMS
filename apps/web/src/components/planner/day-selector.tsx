import { Link } from "react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { formatInZone, shiftDateKey } from "@/lib/dates";
import { cn } from "@/lib/utils";

/** Five-day strip centred on the selected day (Study Planner). */
export function DaySelector({ selected, today, basePath }: { selected: string; today: string; basePath: string }) {
  const days = [-2, -1, 0, 1, 2].map((offset) => shiftDateKey(selected, offset));
  const label = (key: string, pattern: string) => formatInZone(`${key}T12:00:00Z`, pattern, "UTC");
  return (
    <div className="flex items-center gap-1.5">
      <Link
        to={`${basePath}?date=${shiftDateKey(selected, -1)}`}
        aria-label="Previous day"
        preventScrollReset
        className="flex h-9 w-7 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-primary-50 hover:text-ink"
      >
        <ChevronLeft className="h-4 w-4" />
      </Link>
      <ol className="grid flex-1 grid-cols-5 gap-2">
        {days.map((key) => {
          const active = key === selected;
          return (
            <li key={key}>
              <Link
                to={`${basePath}?date=${key}`}
                preventScrollReset
                aria-current={active ? "date" : undefined}
                className={cn(
                  "flex flex-col items-center rounded-2xl py-2.5 transition-colors",
                  active
                    ? "bg-brand-gradient text-white shadow-[0_10px_20px_-10px_rgb(108_92_231/0.8)]"
                    : "border border-line/70 bg-card text-ink hover:border-primary/40",
                )}
              >
                <span className={cn("text-[11px] font-medium", active ? "text-white/80" : "text-muted")}>{label(key, "EEE")}</span>
                <span className="mt-0.5 text-base font-bold">{label(key, "d")}</span>
                <span
                  className={cn("mt-1 h-1 w-1 rounded-full", key === today ? (active ? "bg-white" : "bg-primary") : "bg-transparent")}
                />
              </Link>
            </li>
          );
        })}
      </ol>
      <Link
        to={`${basePath}?date=${shiftDateKey(selected, 1)}`}
        aria-label="Next day"
        preventScrollReset
        className="flex h-9 w-7 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-primary-50 hover:text-ink"
      >
        <ChevronRight className="h-4 w-4" />
      </Link>
    </div>
  );
}
