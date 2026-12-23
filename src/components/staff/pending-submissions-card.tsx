import Link from "next/link";
import { Inbox } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Card, CardHeader, ViewAllLink } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import type { PendingSubmission } from "@/lib/data/staff";
import { relativeTime } from "@/lib/dates";
import { cn } from "@/lib/utils";

export function PendingSubmissionsCard({
  items,
  total,
  basePath,
  className,
}: {
  items: PendingSubmission[];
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
          <p className="mt-1 text-xs text-muted">{total} submission{total === 1 ? "" : "s"} waiting for review</p>
          <ul className="mt-3 flex-1 divide-y divide-line/70">
            {items.map((s) => (
              <li key={s.id}>
                <Link href={`${basePath}/assignments/${s.assignment?.id}?submission=${s.id}`} className="flex items-center gap-3 py-2.5 hover:opacity-80">
                  <Avatar name={s.student?.full_name ?? "Student"} src={s.student?.avatar_url} size={36} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">{s.student?.full_name}</p>
                    <p className="truncate text-xs text-muted">
                      {s.assignment?.title} · {s.assignment?.course?.code}
                    </p>
                  </div>
                  {s.submitted_at ? <span className="shrink-0 text-[11px] text-muted">{relativeTime(s.submitted_at)}</span> : null}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}
