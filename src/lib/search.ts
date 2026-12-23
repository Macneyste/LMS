import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Role } from "@/lib/types";
import { roleLabel } from "@/lib/utils";

export type SearchType = "course" | "lesson" | "assignment" | "class" | "resource" | "person";

export interface SearchResult {
  id: string;
  type: SearchType;
  title: string;
  subtitle?: string;
  href: string;
}

const escapeLike = (value: string) => value.replace(/[%_\\,()]/g, " ").trim();

/** Role-aware search across the records the user can see (RLS-scoped). */
export async function searchAll(supabase: SupabaseClient, role: Role, userId: string, raw: string, limit = 8): Promise<SearchResult[]> {
  const term = escapeLike(raw).slice(0, 80);
  if (term.length < 2) return [];
  const like = `%${term}%`;
  const base = `/${role}`;

  const [courses, lessons, assignments, classes, resources, people] = await Promise.all([
    supabase.from("courses").select("id, title, code").or(`title.ilike.${like},code.ilike.${like}`).limit(limit),
    supabase.from("lessons").select("id, title, module:modules(course_id, course:courses(title))").ilike("title", like).limit(limit),
    supabase.from("assignments").select("id, title, due_date, course:courses(title)").ilike("title", like).limit(limit),
    supabase.from("live_classes").select("id, title, start_time, course:courses(title)").ilike("title", like).order("start_time", { ascending: false }).limit(limit),
    supabase.from("resources").select("id, title, course:courses(title)").ilike("title", like).limit(limit),
    role === "student"
      ? supabase.from("profiles").select("id, full_name, role").in("role", ["teacher", "admin"]).ilike("full_name", like).limit(limit)
      : supabase.from("profiles").select("id, full_name, role, email").neq("id", userId).or(`full_name.ilike.${like},email.ilike.${like}`).limit(limit),
  ]);

  type Named = { title: string } | null;
  const out: SearchResult[] = [];
  for (const c of courses.data ?? []) {
    out.push({ id: c.id, type: "course", title: c.title, subtitle: c.code, href: `${base}/courses/${c.id}` });
  }
  for (const l of (lessons.data ?? []) as unknown as { id: string; title: string; module: { course_id: string; course: Named } | null }[]) {
    if (!l.module) continue;
    out.push({
      id: l.id,
      type: "lesson",
      title: l.title,
      subtitle: l.module.course?.title,
      href: role === "student" ? `${base}/courses/${l.module.course_id}/lessons/${l.id}` : `${base}/courses/${l.module.course_id}`,
    });
  }
  for (const a of (assignments.data ?? []) as unknown as { id: string; title: string; course: Named }[]) {
    out.push({ id: a.id, type: "assignment", title: a.title, subtitle: a.course?.title, href: `${base}/assignments/${a.id}` });
  }
  for (const c of (classes.data ?? []) as unknown as { id: string; title: string; course: Named }[]) {
    out.push({ id: c.id, type: "class", title: c.title, subtitle: c.course?.title, href: `${base}/live-classes/${c.id}` });
  }
  for (const r of (resources.data ?? []) as unknown as { id: string; title: string; course: Named }[]) {
    out.push({ id: r.id, type: "resource", title: r.title, subtitle: r.course?.title, href: `${base}/resources?q=${encodeURIComponent(r.title)}` });
  }
  for (const p of (people.data ?? []) as { id: string; full_name: string; role: Role }[]) {
    if (p.id === userId) continue;
    const href =
      role === "student"
        ? `${base}/messages/${p.id}`
        : role === "teacher"
          ? p.role === "student"
            ? `${base}/students/${p.id}`
            : `${base}/messages/${p.id}`
          : p.role === "student"
            ? `${base}/students/${p.id}`
            : p.role === "teacher"
              ? `${base}/teachers/${p.id}`
              : `${base}/messages/${p.id}`;
    out.push({ id: p.id, type: "person", title: p.full_name, subtitle: roleLabel(p.role), href });
  }
  return out;
}
