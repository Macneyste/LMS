import { Link } from "react-router";
import { CourseIcon } from "@/components/icons";
import { IconBox } from "@/components/ui/icon-box";
import { ProgressBar } from "@/components/ui/progress-bar";
import { shortTeacherName, toneOf } from "@/lib/utils";

/** Course row used on the mobile Home and My Courses screens. */
export function CourseRow({
  href,
  title,
  teacher,
  progress,
  color,
  icon,
}: {
  href: string;
  title: string;
  teacher?: string | null;
  progress: number;
  color: string;
  icon: string;
}) {
  const tone = toneOf(color);
  return (
    <Link
      to={href}
      className="flex items-center gap-3.5 rounded-2xl border border-line/70 bg-card p-3.5 shadow-card transition-colors hover:border-line-strong"
    >
      <IconBox tone={color}>
        <CourseIcon icon={icon} />
      </IconBox>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-sm font-semibold text-ink">{title}</p>
          <span className={`text-[13px] font-semibold ${tone.text}`}>{progress}%</span>
        </div>
        <p className="mt-0.5 truncate text-xs text-muted">{shortTeacherName(teacher) || "No teacher assigned"}</p>
        <ProgressBar value={progress} size="xs" className="mt-2 bg-[#f1f1f7]" barClassName={tone.bar} />
      </div>
    </Link>
  );
}
