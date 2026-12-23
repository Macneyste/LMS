import Link from "next/link";
import { CheckCircle2, Circle, PlayCircle } from "lucide-react";
import type { ModuleWithLessons } from "@/lib/data/courses";
import type { LessonProgress } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Course modules with each lesson's status for the signed-in student. */
export function ModuleList({
  modules,
  progress,
  lessonHref,
}: {
  modules: ModuleWithLessons[];
  progress?: Map<string, LessonProgress>;
  lessonHref: (lessonId: string) => string;
}) {
  return (
    <div className="space-y-3">
      {modules.map((module, index) => {
        const done = module.lessons.filter((l) => progress?.get(l.id)?.completed).length;
        return (
          <details key={module.id} open={index === 0} className="group rounded-card border border-line/70 bg-card shadow-card">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4">
              <div className="min-w-0">
                <p className="text-xs font-medium text-muted">Module {module.position}</p>
                <p className="truncate text-sm font-semibold text-ink">{module.title}</p>
              </div>
              <span className="shrink-0 text-xs font-medium text-muted">
                {progress ? `${done}/${module.lessons.length} done` : `${module.lessons.length} lessons`}
              </span>
            </summary>
            <ul className="border-t border-line">
              {module.lessons.map((lesson) => {
                const p = progress?.get(lesson.id);
                const status = p?.completed ? "done" : p ? "progress" : "new";
                return (
                  <li key={lesson.id}>
                    <Link
                      href={lessonHref(lesson.id)}
                      className="flex items-center gap-3 px-5 py-3 text-sm transition-colors hover:bg-primary-50"
                    >
                      {status === "done" ? (
                        <CheckCircle2 className="h-[18px] w-[18px] shrink-0 text-success" />
                      ) : status === "progress" ? (
                        <PlayCircle className="h-[18px] w-[18px] shrink-0 text-primary" />
                      ) : (
                        <Circle className="h-[18px] w-[18px] shrink-0 text-muted-light" />
                      )}
                      <span className={cn("min-w-0 flex-1 truncate", status === "done" ? "text-ink-soft" : "text-ink")}>
                        {lesson.title}
                      </span>
                      {status === "progress" ? (
                        <span className="text-xs font-semibold text-primary">{Math.round(Number(p!.progress_percentage))}%</span>
                      ) : null}
                      <span className="w-14 shrink-0 text-right text-xs text-muted">{lesson.duration} min</span>
                    </Link>
                  </li>
                );
              })}
              {module.lessons.length === 0 ? <li className="px-5 py-3 text-xs text-muted">No lessons yet.</li> : null}
            </ul>
          </details>
        );
      })}
    </div>
  );
}
