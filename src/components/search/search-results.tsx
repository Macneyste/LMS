import Link from "next/link";
import { BookOpen, ClipboardList, FileText, GraduationCap, SearchX, User, Video } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import type { SearchResult, SearchType } from "@/lib/search";

const groups: { type: SearchType; label: string; Icon: typeof BookOpen; cls: string }[] = [
  { type: "course", label: "Courses", Icon: GraduationCap, cls: "bg-primary-light text-primary" },
  { type: "lesson", label: "Lessons", Icon: BookOpen, cls: "bg-info-light text-info" },
  { type: "assignment", label: "Assignments", Icon: ClipboardList, cls: "bg-warning-light text-warning-600" },
  { type: "class", label: "Live Classes", Icon: Video, cls: "bg-danger-light text-danger" },
  { type: "resource", label: "Resources", Icon: FileText, cls: "bg-success-light text-success-600" },
  { type: "person", label: "People", Icon: User, cls: "bg-primary-light text-primary" },
];

export function SearchResults({ query, results }: { query: string; results: SearchResult[] }) {
  if (query.trim().length < 2) {
    return <EmptyState icon={<SearchX />} title="Search Learnova" description="Type at least two characters to search courses, lessons, assignments and more." />;
  }
  if (!results.length) {
    return <EmptyState icon={<SearchX />} title={`No results for “${query}”`} description="Check the spelling or try a broader term." />;
  }
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {groups.map(({ type, label, Icon, cls }) => {
        const items = results.filter((r) => r.type === type);
        if (!items.length) return null;
        return (
          <section key={type} className="rounded-card border border-line/70 bg-card p-4 shadow-card">
            <h2 className="mb-2 px-1 text-sm font-semibold text-ink">
              {label} <span className="text-muted">({items.length})</span>
            </h2>
            <ul>
              {items.map((r) => (
                <li key={`${r.type}-${r.id}`}>
                  <Link href={r.href} className="flex items-center gap-3 rounded-xl p-2 hover:bg-primary-50">
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${cls}`}>
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-ink">{r.title}</span>
                      {r.subtitle ? <span className="block truncate text-xs text-muted">{r.subtitle}</span> : null}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
