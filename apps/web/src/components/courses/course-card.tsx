import { Link } from "react-router";
import { CourseIcon } from "@/components/icons";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { IconBox } from "@/components/ui/icon-box";
import { ProgressBar } from "@/components/ui/progress-bar";
import { cn, shortTeacherName, toneOf } from "@/lib/utils";

export function CourseCard({
  href,
  title,
  code,
  description,
  color,
  icon,
  progress,
  meta,
  teacherName,
  teacherAvatar,
  badge,
}: {
  href: string;
  title: string;
  code: string;
  description?: string;
  color: string;
  icon: string;
  progress?: number;
  meta?: string;
  teacherName?: string | null;
  teacherAvatar?: string | null;
  badge?: { label: string; tone: "purple" | "blue" | "green" | "orange" | "red" | "gray" };
}) {
  const tone = toneOf(color);
  return (
    <Link
      to={href}
      className="group flex h-full flex-col rounded-card border border-line/70 bg-card p-5 shadow-card transition-shadow hover:shadow-pop"
    >
      <div className="flex items-start justify-between gap-3">
        <IconBox tone={color} size="lg">
          <CourseIcon icon={icon} />
        </IconBox>
        {badge ? <Badge tone={badge.tone}>{badge.label}</Badge> : <Badge tone="gray">{code}</Badge>}
      </div>
      <h3 className="mt-4 text-[15px] font-semibold text-ink group-hover:text-primary">{title}</h3>
      {description ? <p className="mt-1 line-clamp-2 text-[13px] text-muted">{description}</p> : null}
      <div className="mt-auto pt-4">
        {teacherName ? (
          <div className="mb-3 flex items-center gap-2">
            <Avatar name={teacherName} src={teacherAvatar} size={24} />
            <span className="truncate text-xs font-medium text-ink-soft">{shortTeacherName(teacherName)}</span>
          </div>
        ) : null}
        {progress != null ? (
          <>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="text-muted">{meta ?? "Progress"}</span>
              <span className={cn("font-semibold", tone.text)}>{progress}%</span>
            </div>
            <ProgressBar value={progress} barClassName={tone.bar} className="bg-[#f1f1f7]" />
          </>
        ) : meta ? (
          <p className="text-xs text-muted">{meta}</p>
        ) : null}
      </div>
    </Link>
  );
}
