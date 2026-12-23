import { Link } from "react-router";
import { Play } from "lucide-react";

export interface ContinueLearning {
  lessonId: string;
  courseTitle: string;
  lessonTitle: string;
  progress: number;
}

/** Purple gradient “Continue Learning” card with a white circular play button. */
export function ContinueLearningCard({ item }: { item: ContinueLearning | null }) {
  if (!item) {
    return (
      <div className="bg-brand-gradient rounded-[20px] p-5 text-white shadow-[0_18px_40px_-18px_rgb(81_70_229/0.7)]">
        <p className="text-xs font-medium text-white/75">Continue Learning</p>
        <p className="mt-1 text-lg font-semibold">You are all caught up</p>
        <p className="mt-1 text-[13px] text-white/80">Open a course to start a new lesson.</p>
      </div>
    );
  }
  return (
    <Link
      to={`/student/lessons/${item.lessonId}`}
      className="bg-brand-gradient relative block overflow-hidden rounded-[20px] p-5 text-white shadow-[0_18px_40px_-18px_rgb(81_70_229/0.7)]"
    >
      <span aria-hidden className="absolute -right-8 -top-10 h-32 w-32 rounded-full bg-white/10" />
      <span aria-hidden className="absolute -bottom-14 right-16 h-28 w-28 rounded-full bg-white/[0.07]" />
      <div className="relative flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-white/75">Continue Learning</p>
          <p className="mt-1 truncate text-lg font-semibold">{item.courseTitle}</p>
          <p className="truncate text-[13px] text-white/80">{item.lessonTitle}</p>
          <div className="mt-4 flex items-center gap-3">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/25">
              <div className="h-full rounded-full bg-white" style={{ width: `${item.progress}%` }} />
            </div>
            <span className="shrink-0 text-xs font-medium text-white/90">{item.progress}% Complete</span>
          </div>
        </div>
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-primary shadow-pop">
          <Play className="ml-0.5 h-5 w-5 fill-current" />
        </span>
      </div>
    </Link>
  );
}
