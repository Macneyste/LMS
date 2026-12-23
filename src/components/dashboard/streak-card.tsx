import { Flame } from "lucide-react";
import { FlameIllustration } from "@/components/illustrations/flame";
import { cn } from "@/lib/utils";

/** Purple→blue gradient card with the central flame illustration. */
export function StreakCard({ days, className }: { days: number; className?: string }) {
  return (
    <section
      aria-label="Current streak"
      className={cn(
        "bg-brand-gradient relative flex flex-col overflow-hidden rounded-card p-5 text-white shadow-[0_18px_40px_-18px_rgb(81_70_229/0.7)]",
        className,
      )}
    >
      <span aria-hidden className="absolute -right-10 -top-12 h-40 w-40 rounded-full bg-white/10" />
      <span aria-hidden className="absolute -bottom-16 -left-10 h-44 w-44 rounded-full bg-white/[0.06]" />
      <div className="relative flex items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15">
          <Flame className="h-[18px] w-[18px]" />
        </span>
        <h2 className="text-[15px] font-semibold">Current Streak</h2>
      </div>
      <div className="relative flex flex-1 flex-col items-center justify-center pt-2 text-center">
        <FlameIllustration className="h-24 w-20 drop-shadow-[0_8px_18px_rgba(255,182,92,0.45)]" />
        <p className="mt-1 text-[40px] font-bold leading-none tracking-tight">{days}</p>
        <p className="mt-1 text-sm font-medium text-white/85">{days === 1 ? "Day" : "Days"}</p>
        <p className="mt-3 text-[13px] text-white/80">
          {days > 0 ? "Keep it up! You're doing great." : "Complete a lesson today to start a streak."}
        </p>
      </div>
    </section>
  );
}
