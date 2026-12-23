import Link from "next/link";
import { Input } from "@/components/ui/form";
import { cn } from "@/lib/utils";

/** Status chips + search box used on the admin Students / Teachers lists. */
export function PeopleFilters({ base, status, q, counts }: { base: string; status: string; q?: string; counts: Record<string, number> }) {
  const chips = [
    { value: "all", label: "All" },
    { value: "active", label: "Active" },
    { value: "inactive", label: "Inactive" },
  ];
  const href = (s: string) => {
    const p = new URLSearchParams();
    if (s !== "all") p.set("status", s);
    if (q) p.set("q", q);
    const qs = p.toString();
    return qs ? `${base}?${qs}` : base;
  };
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
      <div className="flex flex-1 gap-2">
        {chips.map((c) => (
          <Link
            key={c.value}
            href={href(c.value)}
            scroll={false}
            className={cn(
              "rounded-full px-3.5 py-1.5 text-[13px] font-semibold",
              status === c.value ? "bg-primary text-white" : "border border-line bg-card text-ink-soft hover:border-primary/40",
            )}
          >
            {c.label} <span className="opacity-70">{counts[c.value] ?? 0}</span>
          </Link>
        ))}
      </div>
      <form action={base} className="sm:w-64">
        {status !== "all" ? <input type="hidden" name="status" value={status} /> : null}
        <Input name="q" defaultValue={q} placeholder="Search by name or email…" aria-label="Search" className="h-10" />
      </form>
    </div>
  );
}
