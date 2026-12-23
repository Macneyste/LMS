import { Link } from "react-router";
import { UserPlus } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Card, CardHeader, ViewAllLink } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { relativeTime } from "@/lib/dates";
import { cn } from "@/lib/utils";

export type { Enrollment as RecentEnrollment } from "@learnova/shared-types";
import type { Enrollment as RecentEnrollment } from "@learnova/shared-types";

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
              <Link to={`/admin/students/${e.student.id}`} className="flex items-center gap-3 py-2.5 hover:opacity-80">
                <Avatar name={e.student.fullName} src={e.student.avatarUrl} size={36} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{e.student.fullName}</p>
                  <p className="truncate text-xs text-muted">{e.course.title}</p>
                </div>
                <span className="shrink-0 text-[11px] text-muted">{relativeTime(e.enrolledAt)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
