import type { Metadata } from "next";
import { SearchPage } from "@/components/search/search-page";
import { requireRole } from "@/lib/auth";

export const metadata: Metadata = { title: "Search" };

export default async function StudentSearch({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await requireRole("student");
  const { q } = await searchParams;
  return <SearchPage user={user} query={(q ?? "").slice(0, 80)} />;
}
