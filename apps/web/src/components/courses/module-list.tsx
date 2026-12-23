import { Link } from "react-router";
import { CheckCircle2, Circle, PlayCircle } from "lucide-react";
import type { CourseModule } from "@learnova/shared-types";
import { cn } from "@/lib/utils";

export const minutes = (seconds: number) => Math.max(1, Math.round(seconds / 60));

/** Course modules with each lesson's status for the signed-in student. */
export function ModuleList({
  modules,
  lessonHref,
  showProgress = true,
  currentLessonId,
}: {
  modules: CourseModule[];
  lessonHref: (lessonId: string) => string;
  showProgress?: boolean;
  currentLessonId?: string;
}) {
  return (
    <div className="space-y-3">
      {modules.map((module, index) => {
        const done = module.lessons.filter((l) => l.progress?.completed).length;
        const open = currentLessonId ? module.lessons.some((l) => l.id === currentLessonId) : index === 0;
        return (
          <details key={module.id} open={open} className="group rounded-card border border-line/70 bg-card shadow-card">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4">
              <div className="min-w-0">
                <p className="text-xs font-medium text-muted">Module {module.position}</p>
                <p className="truncate text-sm font-semibold text-ink">{module.title}</p>
              </div>
              <span className="shrink-0 text-xs font-medium text-muted">
                {showProgress ? `${done}/${module.lessons.length} done` : `${module.lessons.length} lessons`}
              </span>
            </summary>
            <ul className="border-t border-line">
              {module.lessons.map((lesson) => {
                const p = lesson.progress;
                const status = p?.completed ? "done" : p && p.progressPercentage > 0 ? "progress" : "new";
                return (
                  <li key={lesson.id}>
                    <Link
                      to={lessonHref(lesson.id)}
                      aria-current={lesson.id === currentLessonId ? "page" : undefined}
                      className={cn("flex items-center gap-3 px-5 py-3 text-sm transition-colors hover:bg-primary-50", lesson.id === currentLessonId && "bg-primary-50")}
                    >
                      {!showProgress ? (
                        <PlayCircle className="h-[18px] w-[18px] shrink-0 text-muted" />
                      ) : status === "done" ? (
                        <CheckCircle2 className="h-[18px] w-[18px] shrink-0 text-success" />
                      ) : status === "progress" ? (
                        <PlayCircle className="h-[18px] w-[18px] shrink-0 text-primary" />
                      ) : (
                        <Circle className="h-[18px] w-[18px] shrink-0 text-muted-light" />
                      )}
                      <span className={cn("min-w-0 flex-1 truncate", status === "done" ? "text-ink-soft" : "text-ink")}>{lesson.title}</span>
                      {showProgress && status === "progress" ? <span className="text-xs font-semibold text-primary">{Math.round(p!.progressPercentage)}%</span> : null}
                      {!lesson.published ? <span className="rounded-full bg-warning-light px-2 py-0.5 text-[10px] font-semibold text-warning-600">Draft</span> : null}
                      <span className="w-14 shrink-0 text-right text-xs text-muted">{minutes(lesson.duration)} min</span>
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
