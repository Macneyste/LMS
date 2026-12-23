import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getGradebook } from "@/lib/data/gradebook";
import { createClient } from "@/lib/supabase/server";
import { toCsv } from "@/lib/csv";

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user || user.profile.status !== "active" || user.profile.role === "student") {
    return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  }
  const courseId = request.nextUrl.searchParams.get("course") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(courseId)) return NextResponse.json({ error: "Invalid course" }, { status: 400 });
  const supabase = await createClient();
  const { data: allowed } = await supabase.rpc("can_manage_course", { p_course: courseId });
  if (!allowed) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const { data: course } = await supabase.from("courses").select("code").eq("id", courseId).maybeSingle();
  const book = await getGradebook(supabase, courseId);
  const header = ["Student", "Email", ...book.assignments.map((a) => `${a.title} (/${a.total_marks})`), "Average %", "Grade points", "Letter"];
  const rows = book.students.map((s) => [
    s.full_name,
    s.email,
    ...book.assignments.map((a) => {
      const c = s.cells[a.id];
      return c?.marks != null ? c.marks : c?.status === "submitted" ? "submitted" : "";
    }),
    s.average ?? "",
    s.points ?? "",
    s.letter ?? "",
  ]);
  return new NextResponse(toCsv([header, ...rows]), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="gradebook-${course?.code ?? "course"}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
