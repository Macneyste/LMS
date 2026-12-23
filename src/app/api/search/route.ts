import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { searchAll } from "@/lib/search";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user || user.profile.status !== "active") {
    return NextResponse.json({ results: [] }, { status: 401 });
  }
  const q = request.nextUrl.searchParams.get("q") ?? "";
  const limit = Math.min(10, Math.max(1, Number(request.nextUrl.searchParams.get("limit")) || 6));
  const supabase = await createClient();
  const all = await searchAll(supabase, user.profile.role, user.id, q, limit);
  // Interleave result types so suggestions show a mix rather than one type.
  const byType = new Map<string, typeof all>();
  for (const r of all) byType.set(r.type, [...(byType.get(r.type) ?? []), r]);
  const mixed: typeof all = [];
  while (mixed.length < limit && [...byType.values()].some((list) => list.length)) {
    for (const list of byType.values()) {
      const next = list.shift();
      if (next && mixed.length < limit) mixed.push(next);
    }
  }
  return NextResponse.json({ results: mixed }, { headers: { "Cache-Control": "private, no-store" } });
}
