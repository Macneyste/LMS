import Link from "next/link";
import { BookOpen, Layers, Users } from "lucide-react";
import { CourseIcon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { ProgressBar } from "@/components/ui/progress-bar";
import type { ManagedCourse } from "@/lib/data/staff";
import { cn, shortTeacherName, toneOf } from "@/lib/utils";

export function ManagedCourseCard({ course, href }: { course: ManagedCourse; href: string }) {
  const tone = toneOf(course.color);
  return (
    <Link href={href} className="group flex flex-col rounded-card border border-line/70 bg-card p-5 shadow-card transition-shadow hover:shadow-pop">
      <div className="flex items-start justify-between gap-3">
        <span className={cn("flex h-12 w-12 items-center justify-center rounded-2xl [&_svg]:h-6 [&_svg]:w-6", tone.bg, tone.text)}>
          <CourseIcon icon={course.icon} />
        </span>
        {course.status !== "active" ? (
          <Badge tone={course.status === "draft" ? "orange" : "gray"}>{course.status === "draft" ? "Draft" : "Archived"}</Badge>
        ) : (
          <span className="text-xs font-semibold text-muted">{course.code}</span>
        )}
      </div>
      <h3 className="mt-4 line-clamp-1 text-base font-semibold text-ink group-hover:text-primary">{course.title}</h3>
      <p className="mt-1 line-clamp-2 min-h-[2.5rem] text-[13px] text-muted">{course.description || "No description yet."}</p>
      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft">
        <span className="flex items-center gap-1.5">
          <Users className="h-3.5 w-3.5 text-muted" /> {course.students} students
        </span>
        <span className="flex items-center gap-1.5">
          <Layers className="h-3.5 w-3.5 text-muted" /> {course.modules} modules
        </span>
        <span className="flex items-center gap-1.5">
          <BookOpen className="h-3.5 w-3.5 text-muted" /> {course.lessons} lessons
        </span>
      </div>
      <div className="mt-4">
        <div className="mb-1.5 flex justify-between text-xs">
          <span className="text-muted">Average progress</span>
          <span className={cn("font-semibold", tone.text)}>{course.averageProgress}%</span>
        </div>
        <ProgressBar value={course.averageProgress} barClassName={tone.bar} className="bg-[#f1f1f7]" label="Average progress" />
      </div>
      {course.teachers.length ? (
        <p className="mt-3 truncate text-xs text-muted">{course.teachers.map((t) => shortTeacherName(t.full_name)).join(", ")}</p>
      ) : null}
    </Link>
  );
}
