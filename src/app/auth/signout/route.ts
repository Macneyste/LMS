import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

async function signOut(request: NextRequest, notice: string) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  const url = new URL("/login", request.nextUrl.origin);
  url.searchParams.set("notice", notice);
  const response = NextResponse.redirect(url, { status: 303 });
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

/** Logout button (form POST). */
export async function POST(request: NextRequest) {
  return signOut(request, "signed-out");
}

/** Used when a deactivated account is detected during a request. */
export async function GET(request: NextRequest) {
  const reason = request.nextUrl.searchParams.get("reason");
  return signOut(request, reason === "inactive" ? "inactive" : "signed-out");
}
