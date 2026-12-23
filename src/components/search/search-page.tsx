import { Search } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import type { SessionUser } from "@/lib/auth";
import { searchAll } from "@/lib/search";
import { createClient } from "@/lib/supabase/server";
import { SearchResults } from "./search-results";

/** Full search results page shared by every role. */
export async function SearchPage({ user, query }: { user: SessionUser; query: string }) {
  const role = user.profile.role;
  const supabase = await createClient();
  const results = await searchAll(supabase, role, user.id, query, 12);
  return (
    <>
      <PageHeader title="Search" subtitle={query ? `Results for “${query}”` : undefined} backHref={`/${role}/dashboard`} />
      <form action={`/${role}/search`} role="search" className="mb-5 md:hidden">
        <label className="flex h-12 items-center gap-2.5 rounded-xl border border-line bg-card px-4 shadow-card focus-within:border-primary">
          <Search className="h-4 w-4 text-muted" />
          <input name="q" defaultValue={query} placeholder="Search courses, lessons, people…" className="flex-1 bg-transparent text-sm outline-none" aria-label="Search" />
        </label>
      </form>
      <SearchResults query={query} results={results} />
    </>
  );
}
