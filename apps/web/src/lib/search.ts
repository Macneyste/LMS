import type { Endpoints } from "@learnova/api-client";
import type { RoleSegment } from "./types";

export type SearchResult = Awaited<ReturnType<Endpoints["search"]>>;

export interface Suggestion {
  id: string;
  type: "course" | "assignment" | "resource" | "person";
  title: string;
  subtitle?: string;
  href: string;
}

/** Flatten grouped search results into links for the current role. */
export function toSuggestions(result: SearchResult, segment: RoleSegment): Suggestion[] {
  const people = result.people.map((p): Suggestion => {
    let href = `/${segment}/messages?to=${p.id}`;
    if (segment === "admin") href = p.role === "TEACHER" ? `/admin/teachers/${p.id}` : p.role === "STUDENT" ? `/admin/students/${p.id}` : href;
    else if (segment === "teacher" && p.role === "STUDENT") href = `/teacher/students/${p.id}`;
    return { id: p.id, type: "person", title: p.fullName, subtitle: p.role.toLowerCase(), href };
  });
  return [
    ...result.courses.map((c): Suggestion => ({ id: c.id, type: "course", title: c.title, subtitle: c.code, href: `/${segment}/courses/${c.id}` })),
    ...result.assignments.map((a): Suggestion => ({ id: a.id, type: "assignment", title: a.title, subtitle: a.course.title, href: `/${segment}/assignments/${a.id}` })),
    ...result.resources.map((r): Suggestion => ({ id: r.id, type: "resource", title: r.title, subtitle: r.type.toLowerCase(), href: `/${segment}/resources?q=${encodeURIComponent(r.title)}` })),
    ...people,
  ];
}
