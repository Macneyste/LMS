import Link from "next/link";
import { UserPlus } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Card, CardHeader, ViewAllLink } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { relativeTime } from "@/lib/dates";
import { cn } from "@/lib/utils";

export interface RecentEnrollment {
  id: string;
  created_at: string;
  student: { id: string; full_name: string; avatar_url: string | null } | null;
  course: { title: string; code: string } | null;
}

export function RecentEnrollmentsCard({ items, className }: { items: RecentEnrollment[]; className?: string }) {
  return (
    <Card className={cn("flex flex-col p-5", className)}>
      <CardHeader title="Recent Enrollments" action={<ViewAllLink href="/admin/enrollments" />} />
      {items.length === 0 ? (
        <EmptyState icon={<UserPlus />} title="No enrollments yet" />
      ) : (
        <ul className="mt-3 flex-1 divide-y divide-line/70">
          {items.map((e) => (
            <li key={e.id}>
              <Link href={`/admin/students/${e.student?.id}`} className="flex items-center gap-3 py-2.5 hover:opacity-80">
                <Avatar name={e.student?.full_name ?? "Student"} src={e.student?.avatar_url} size={36} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{e.student?.full_name}</p>
                  <p className="truncate text-xs text-muted">{e.course?.title}</p>
                </div>
                <span className="shrink-0 text-[11px] text-muted">{relativeTime(e.created_at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
