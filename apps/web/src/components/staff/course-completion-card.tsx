import { Link } from "react-router";
import { BookOpen } from "lucide-react";
import { CourseIcon } from "@/components/icons";
import { Card, CardHeader, ViewAllLink } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { IconBox } from "@/components/ui/icon-box";
import { ProgressBar } from "@/components/ui/progress-bar";
import { cn, toneOf } from "@/lib/utils";

export interface CompletionCourse {
  id: string;
  title: string;
  color: string;
  icon: string;
  students: number;
  averageProgress: number;
}

export function CourseCompletionCard({
  courses,
  basePath,
  title = "Course Completion",
  className,
}: {
  courses: CompletionCourse[];
  basePath: string;
  title?: string;
  className?: string;
}) {
  return (
    <Card className={cn("flex flex-col p-5", className)}>
      <CardHeader title={title} action={<ViewAllLink href={`${basePath}/courses`} />} />
      {courses.length === 0 ? (
        <EmptyState icon={<BookOpen />} title="No courses yet" />
      ) : (
        <ul className="mt-4 flex-1 space-y-4">
          {courses.slice(0, 5).map((c) => {
            const tone = toneOf(c.color);
            const value = c.students ? c.averageProgress : 0;
            return (
              <li key={c.id}>
                <Link to={`${basePath}/courses/${c.id}`} className="group flex items-center gap-3">
                  <IconBox tone={c.color} size="sm">
                    <CourseIcon icon={c.icon} />
                  </IconBox>
                  <div className="min-w-0 flex-1">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <p className="truncate text-[13px] font-semibold text-ink group-hover:text-primary">{c.title}</p>
                      <span className={cn("text-xs font-semibold", tone.text)}>{value}%</span>
                    </div>
                    <ProgressBar value={value} barClassName={tone.bar} className="h-1.5 bg-[#f1f1f7]" label={`${c.title} average progress`} />
                    <p className="mt-1 text-[11px] text-muted">
                      {c.students} student{c.students === 1 ? "" : "s"}
                    </p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
