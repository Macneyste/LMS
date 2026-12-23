import { Link, useNavigate, useSearchParams } from "react-router";
import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import { api } from "@/lib/api";
import { toSuggestions, type Suggestion } from "@/lib/search";
import { cn } from "@/lib/utils";
import { useShell } from "./shell-context";

/** Global search: submits to /{role}/search and shows live suggestions. */
export function SearchInput({ className }: { className?: string }) {
  const { user } = useShell();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [query, setQuery] = useState(params.get("q") ?? "");
  const [results, setResults] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLFormElement>(null);
  const shown = query.trim().length >= 2 ? results : [];

  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const result = await api.search(term, 6);
        if (cancelled) return;
        setResults(toSuggestions(result, user.segment).slice(0, 8));
        setOpen(true);
      } catch {
        if (!cancelled) setResults([]);
      }
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, user.segment]);

  useEffect(() => {
    const onPointer = (event: PointerEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, []);

  return (
    <form
      ref={wrapper}
      role="search"
      className={cn("relative", className)}
      onSubmit={(event) => {
        event.preventDefault();
        setOpen(false);
        const term = query.trim();
        if (term) navigate(`/${user.segment}/search?q=${encodeURIComponent(term)}`);
      }}
    >
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted" />
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onFocus={() => shown.length && setOpen(true)}
        placeholder="Search for courses, classes..."
        aria-label="Search"
        className="h-11 w-full rounded-xl border border-line bg-card pl-11 pr-4 text-sm text-ink outline-none placeholder:text-muted-light focus:border-primary focus:ring-4 focus:ring-primary/10"
      />
      {open && query.trim().length >= 2 ? (
        <div className="absolute left-0 right-0 top-full z-40 mt-2 overflow-hidden rounded-xl border border-line bg-card shadow-pop">
          {shown.length === 0 ? (
            <p className="px-4 py-3 text-xs text-muted">No matches for “{query.trim()}”.</p>
          ) : (
            <ul className="py-1">
              {shown.map((r) => (
                <li key={`${r.type}-${r.id}`}>
                  <Link
                    to={r.href}
                    onClick={() => setOpen(false)}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-primary-50"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-medium text-ink">{r.title}</span>
                      {r.subtitle ? <span className="block truncate text-xs text-muted">{r.subtitle}</span> : null}
                    </span>
                    <span className="shrink-0 rounded-full bg-primary-light px-2 py-0.5 text-[10px] font-semibold uppercase text-primary">
                      {r.type}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <button
            type="submit"
            className="block w-full border-t border-line px-4 py-2.5 text-left text-xs font-semibold text-primary hover:bg-primary-50"
          >
            See all results for “{query.trim()}”
          </button>
        </div>
      ) : null}
    </form>
  );
}
