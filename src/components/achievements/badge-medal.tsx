import { Lock } from "lucide-react";
import { AchievementIcon } from "@/components/icons";
import { cn } from "@/lib/utils";

/** Circular achievement badge tinted with the achievement's colour. */
export function BadgeMedal({
  icon,
  color,
  locked,
  size = "md",
  className,
}: {
  icon: string;
  color: string;
  locked?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const dims = { sm: "h-11 w-11 [&_svg]:h-5 [&_svg]:w-5", md: "h-16 w-16 [&_svg]:h-7 [&_svg]:w-7", lg: "h-20 w-20 [&_svg]:h-9 [&_svg]:w-9" }[size];
  const tint = locked ? "#B8B8C7" : color;
  return (
    <span
      className={cn("relative inline-flex shrink-0 items-center justify-center rounded-full", dims, className)}
      style={{
        background: `radial-gradient(circle at 30% 25%, ${tint}26, ${tint}14 70%)`,
        boxShadow: `inset 0 0 0 3px ${tint}33`,
        color: tint,
      }}
    >
      <AchievementIcon icon={icon} />
      {locked ? (
        <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-card bg-muted-light text-white [&_svg]:!h-2.5 [&_svg]:!w-2.5">
          <Lock />
        </span>
      ) : null}
    </span>
  );
}
