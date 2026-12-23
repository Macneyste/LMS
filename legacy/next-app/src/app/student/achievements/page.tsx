import type { Metadata } from "next";
import { Trophy } from "lucide-react";
import { BadgeMedal } from "@/components/achievements/badge-medal";
import { TrophyIllustration } from "@/components/illustrations/trophy";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ProgressBar } from "@/components/ui/progress-bar";
import { requireRole } from "@/lib/auth";
import { getMyAchievements } from "@/lib/data/achievements";
import { formatDate } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { percent } from "@/lib/utils";

export const metadata: Metadata = { title: "Achievements" };

export default async function StudentAchievements() {
  const user = await requireRole("student");
  const supabase = await createClient();
  await supabase.rpc("award_my_achievements");
  const { earned, locked, total } = await getMyAchievements(supabase);
  const featured = earned.slice(0, 4);

  return (
    <>
      <PageHeader title="Achievements" subtitle="Badges you've earned while learning" backHref="/student/settings" />
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5">
          <Card className="bg-brand-gradient relative overflow-hidden border-0 p-5 text-white">
            <div className="relative z-10 max-w-[60%]">
              <p className="text-sm font-medium text-white/80">Achievements earned</p>
              <p className="mt-1 text-[34px] font-bold leading-none">
                {earned.length}
                <span className="text-lg font-semibold text-white/70">/{total}</span>
              </p>
              <ProgressBar value={percent(earned.length, total)} className="mt-4 bg-white/25" barClassName="bg-white" label="Achievements earned" />
              <p className="mt-2 text-xs text-white/80">{total - earned.length} more to unlock</p>
            </div>
            <TrophyIllustration className="absolute -right-6 bottom-0 w-[55%] max-w-[190px]" />
          </Card>

          <Card className="p-5">
            <CardHeader title="Badges" />
            {featured.length === 0 ? (
              <p className="mt-3 text-sm text-muted">Complete lessons and goals to earn your first badge.</p>
            ) : (
              <ul className="mt-4 grid grid-cols-4 gap-2">
                {featured.map((a) => (
                  <li key={a.id} className="flex flex-col items-center text-center">
                    <BadgeMedal icon={a.icon_url} color={a.badge_color} />
                    <span className="mt-2 text-[11px] font-semibold leading-tight text-ink">{a.title}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-6 lg:col-span-2">
          <section>
            <h2 className="mb-3 text-base font-semibold text-ink">Recent Badges</h2>
            {earned.length === 0 ? (
              <EmptyState icon={<Trophy />} title="No badges yet" description="Your first badge is just a lesson away." />
            ) : (
              <ul className="space-y-3">
                {earned.map((a) => (
                  <li key={a.id} className="flex items-center gap-3.5 rounded-2xl border border-line/70 bg-card p-3.5 shadow-card">
                    <BadgeMedal icon={a.icon_url} color={a.badge_color} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink">{a.title}</p>
                      <p className="truncate text-xs text-muted">{a.description}</p>
                    </div>
                    {a.earnedAt ? <span className="shrink-0 text-xs text-muted">{formatDate(a.earnedAt, user.timeZone)}</span> : null}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {locked.length ? (
            <section>
              <h2 className="mb-3 text-base font-semibold text-ink">Locked</h2>
              <ul className="grid gap-3 sm:grid-cols-2">
                {locked.map((a) => {
                  const pct = percent(a.current, a.threshold);
                  return (
                    <li key={a.id} className="flex items-center gap-3.5 rounded-2xl border border-line/70 bg-card p-3.5 shadow-card">
                      <BadgeMedal icon={a.icon_url} color={a.badge_color} size="sm" locked />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-sm font-semibold text-ink">{a.title}</p>
                          <span className="text-[11px] font-semibold text-muted">
                            {Math.round(a.current)}/{a.threshold}
                          </span>
                        </div>
                        <p className="truncate text-xs text-muted">{a.description}</p>
                        <ProgressBar value={pct} className="mt-2 h-1.5" label={`${a.title} progress`} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}
        </div>
      </div>
    </>
  );
}
