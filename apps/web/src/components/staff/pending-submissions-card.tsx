import { Link } from "react-router";
import { Inbox } from "lucide-react";
import type { TeacherDashboard } from "@learnova/shared-types";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, ViewAllLink } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { relativeTime } from "@/lib/dates";
import { cn } from "@/lib/utils";

export function PendingSubmissionsCard({
  items,
  total,
  basePath,
  className,
}: {
  items: TeacherDashboard["toGrade"];
  total: number;
  basePath: string;
  className?: string;
}) {
  return (
    <Card className={cn("flex flex-col p-5", className)}>
      <CardHeader title="Pending Assignments" action={<ViewAllLink href={`${basePath}/assignments?tab=review`} />} />
      {items.length === 0 ? (
        <EmptyState icon={<Inbox />} title="All caught up" description="No submissions are waiting for review." />
      ) : (
        <>
          <p className="mt-1 text-xs text-muted">
            {total} submission{total === 1 ? "" : "s"} waiting for review
          </p>
          <ul className="mt-3 flex-1 divide-y divide-line/70">
            {items.slice(0, 5).map((s) => (
              <li key={s.submissionId}>
                <Link to={`${basePath}/assignments/${s.assignment.id}?submission=${s.submissionId}`} className="flex items-center gap-3 py-2.5 hover:opacity-80">
                  <Avatar name={s.student.fullName} src={s.student.avatarUrl} size={36} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">{s.student.fullName}</p>
                    <p className="truncate text-xs text-muted">
                      {s.assignment.title} · {s.course.code}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    {s.submittedAt ? <span className="text-[11px] text-muted">{relativeTime(s.submittedAt)}</span> : null}
                    {s.isLate ? <Badge tone="red">Late</Badge> : null}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}
