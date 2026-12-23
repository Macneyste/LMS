import type { Metadata } from "next";
import Link from "next/link";
import { BadgeMedal } from "@/components/achievements/badge-medal";
import { TrophyIllustration } from "@/components/illustrations/trophy";
import { requireRole } from "@/lib/auth";
import { getMyAchievements } from "@/lib/data/achievements";
import { getGoalCompletion } from "@/lib/data/student";
import { createClient } from "@/lib/supabase/server";
import { firstName } from "@/lib/utils";

export const metadata: Metadata = { title: "Great Work!" };

export default async function Celebrate() {
  const user = await requireRole("student");
  const supabase = await createClient();
  await supabase.rpc("award_my_achievements");
  const [completion, { earned }] = await Promise.all([getGoalCompletion(supabase, user.id), getMyAchievements(supabase)]);
  const fresh = earned.filter((a) => a.earnedAt && Date.now() - new Date(a.earnedAt).getTime() < 10 * 60_000);

  return (
    <div className="bg-night-gradient fixed inset-0 z-[60] flex flex-col items-center justify-center overflow-y-auto px-6 py-10 text-center text-white">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,rgb(139_124_246/0.35),transparent_60%)]" />
      <div className="relative flex w-full max-w-sm flex-col items-center">
        <TrophyIllustration className="w-64 max-w-full" />
        <h1 className="mt-6 text-[26px] font-bold leading-tight">Great Work, {firstName(user.profile.full_name)}! 🎉</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-white/75">
          You have completed {completion.percent}% of your goals.
          <br />
          Keep up the amazing progress!
        </p>
        {fresh.length ? (
          <div className="mt-6 w-full rounded-2xl bg-white/10 p-4 text-left backdrop-blur">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-white/60">New badge{fresh.length > 1 ? "s" : ""} unlocked</p>
            <ul className="space-y-3">
              {fresh.map((a) => (
                <li key={a.id} className="flex items-center gap-3">
                  <BadgeMedal icon={a.icon_url} color={a.badge_color} size="sm" className="bg-white" />
                  <div>
                    <p className="text-sm font-semibold">{a.title}</p>
                    <p className="text-xs text-white/65">{a.description}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <Link
          href="/student/achievements"
          className="mt-8 inline-flex h-12 w-full items-center justify-center rounded-full bg-white text-[15px] font-semibold text-primary shadow-pop transition-transform hover:scale-[1.02]"
        >
          View Achievements
        </Link>
        <Link href="/student/planner/goals" className="mt-4 text-sm font-medium text-white/70 hover:text-white">
          Back to goals
        </Link>
      </div>
    </div>
  );
}
