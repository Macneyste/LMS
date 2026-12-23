import { Link } from "react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { MonthSelect } from "./month-select";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function key(y: number, m: number, d: number) {
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Seven-column month grid; selected date is a purple circle, events show a dot. */
export function MonthCalendar({
  month,
  selected,
  today,
  eventDays,
  basePath,
}: {
  month: string; // yyyy-MM
  selected: string; // yyyy-MM-dd
  today: string;
  eventDays: Set<string>;
  basePath: string;
}) {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = first.getUTCDay();
  const prevDays = new Date(Date.UTC(y, m - 1, 0)).getUTCDate();
  const cells: { day: number; key: string; inMonth: boolean }[] = [];

  for (let i = lead - 1; i >= 0; i -= 1) {
    const d = prevDays - i;
    const pm = m === 1 ? 12 : m - 1;
    const py = m === 1 ? y - 1 : y;
    cells.push({ day: d, key: key(py, pm, d), inMonth: false });
  }
  for (let d = 1; d <= daysInMonth; d += 1) cells.push({ day: d, key: key(y, m, d), inMonth: true });
  let trailing = 1;
  while (cells.length % 7 !== 0) {
    const nm = m === 12 ? 1 : m + 1;
    const ny = m === 12 ? y + 1 : y;
    cells.push({ day: trailing, key: key(ny, nm, trailing), inMonth: false });
    trailing += 1;
  }

  const prev = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  const options = Array.from({ length: 12 }, (_, i) => ({
    value: `${y}-${String(i + 1).padStart(2, "0")}`,
    label: `${MONTHS[i]} ${y}`,
  }));

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <MonthSelect value={month} options={options} basePath={basePath} />
        <div className="flex items-center gap-2">
          <Link
            to={`${basePath}?month=${prev}`}
            aria-label="Previous month"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-card text-ink-soft hover:text-primary"
          >
            <ChevronLeft className="h-4 w-4" />
          </Link>
          <Link
            to={`${basePath}?month=${next}`}
            aria-label="Next month"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-card text-ink-soft hover:text-primary"
          >
            <ChevronRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
      <div className="grid grid-cols-7 text-center">
        {WEEKDAYS.map((d) => (
          <div key={d} className="pb-2 text-xs font-medium text-muted">
            {d}
          </div>
        ))}
        {cells.map((cell) => {
          const isSelected = cell.key === selected;
          const isToday = cell.key === today;
          return (
            <div key={cell.key} className="flex justify-center py-1">
              <Link
                to={`${basePath}?month=${cell.key.slice(0, 7)}&date=${cell.key}`}
                preventScrollReset
                aria-label={cell.key}
                aria-current={isSelected ? "date" : undefined}
                className={cn(
                  "relative flex h-10 w-10 flex-col items-center justify-center rounded-full text-sm font-medium transition-colors",
                  isSelected
                    ? "bg-primary text-white shadow-[0_6px_14px_-6px_rgb(108_92_231/0.8)]"
                    : cell.inMonth
                      ? "text-ink hover:bg-primary-light"
                      : "text-muted-light hover:bg-primary-50",
                  isToday && !isSelected && "text-primary ring-1 ring-inset ring-primary/40",
                )}
              >
                {cell.day}
                {eventDays.has(cell.key) ? (
                  <span
                    className={cn(
                      "absolute bottom-1.5 h-1 w-1 rounded-full",
                      isSelected ? "bg-white" : "bg-primary",
                    )}
                  />
                ) : null}
              </Link>
            </div>
          );
        })}
      </div>
    </div>
  );
}
