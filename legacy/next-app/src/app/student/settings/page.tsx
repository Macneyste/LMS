import type { Metadata } from "next";
import { SettingsOverview } from "@/components/settings/settings-overview";
import { requireRole } from "@/lib/auth";
import { getMyAchievements } from "@/lib/data/achievements";
import { getStreak, getStudentCourses } from "@/lib/data/student";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Profile" };

export default async function StudentSettings() {
  const user = await requireRole("student");
  const supabase = await createClient();
  const [courses, achievements, streak] = await Promise.all([
    getStudentCourses(supabase, user.id),
    getMyAchievements(supabase),
    getStreak(supabase, user.id, user.timeZone),
  ]);
  return (
    <SettingsOverview
      user={user}
      stats={[
        { label: "Courses", value: courses.filter((c) => c.enrollmentStatus === "active").length },
        { label: "Badges", value: achievements.earned.length },
        { label: "Day Streak", value: streak.current },
      ]}
    />
  );
}
