import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Achievement, AchievementProgress } from "@/lib/types";

export interface AchievementWithProgress extends Achievement {
  earned: boolean;
  earnedAt: string | null;
  current: number;
  threshold: number;
}

/** Every achievement with the signed-in student's progress (earned first by date). */
export async function getMyAchievements(supabase: SupabaseClient) {
  const [{ data: list }, { data: progress }] = await Promise.all([
    supabase.from("achievements").select("*").order("position"),
    supabase.rpc("my_achievement_progress"),
  ]);
  const byId = new Map(((progress ?? []) as AchievementProgress[]).map((p) => [p.achievement_id, p]));
  const all: AchievementWithProgress[] = ((list ?? []) as Achievement[]).map((a) => {
    const p = byId.get(a.id);
    return {
      ...a,
      earned: p?.earned ?? false,
      earnedAt: p?.earned_at ?? null,
      current: Number(p?.current_value ?? 0),
      threshold: Number(p?.threshold ?? a.criteria.threshold),
    };
  });
  const earned = all.filter((a) => a.earned).sort((a, b) => (b.earnedAt ?? "").localeCompare(a.earnedAt ?? ""));
  const locked = all
    .filter((a) => !a.earned)
    .sort((a, b) => b.current / (b.threshold || 1) - a.current / (a.threshold || 1) || a.position - b.position);
  return { all, earned, locked, total: all.length };
}
