import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { resolveFileUrl } from "@/lib/data/common";
import { createClient } from "@/lib/supabase/server";

const ALLOWED_BUCKETS = new Set(["avatars", "course-files", "submissions", "message-attachments"]);

/**
 * Opens a stored file. The signed URL is created with the caller's own
 * session, so Storage RLS decides whether they may read the object.
 */
export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user || user.profile.status !== "active") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const ref = request.nextUrl.searchParams.get("ref") ?? "";
  if (/^https?:\/\//i.test(ref)) return NextResponse.redirect(ref);

  const bucket = ref.split("/")[0];
  if (!ALLOWED_BUCKETS.has(bucket) || ref.includes("..")) {
    return NextResponse.json({ error: "Invalid file reference" }, { status: 400 });
  }

  const supabase = await createClient();
  const url = await resolveFileUrl(supabase, ref, 120);
  if (!url) return NextResponse.json({ error: "File not found or access denied" }, { status: 404 });

  const response = NextResponse.redirect(url);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
