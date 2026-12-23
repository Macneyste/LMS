"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import type { Role } from "@/lib/types";
import { roleLabel } from "@/lib/utils";

export function ContactPicker({
  contacts,
  basePath,
}: {
  contacts: { id: string; full_name: string; avatar_url: string | null; role: Role; subtitle?: string }[];
  basePath: string;
}) {
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return term ? contacts.filter((c) => `${c.full_name} ${c.subtitle ?? ""}`.toLowerCase().includes(term)) : contacts;
  }, [q, contacts]);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b border-line p-4">
        <label className="flex h-11 items-center gap-2 rounded-xl border border-line bg-background px-3.5 focus-within:border-primary">
          <Search className="h-4 w-4 text-muted" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search people…"
            aria-label="Search people"
            className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-light"
          />
        </label>
      </div>
      <ul className="min-h-0 flex-1 divide-y divide-line/70 overflow-y-auto">
        {list.length === 0 ? <li className="p-8 text-center text-sm text-muted">No one found.</li> : null}
        {list.map((c) => (
          <li key={c.id}>
            <Link href={`${basePath}/${c.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-primary-50/60">
              <Avatar name={c.full_name} src={c.avatar_url} size={40} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-ink">{c.full_name}</p>
                <p className="truncate text-xs text-muted">{c.subtitle ?? roleLabel(c.role)}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
