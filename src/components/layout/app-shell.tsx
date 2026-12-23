import type { ReactNode } from "react";
import { createClient } from "@/lib/supabase/server";
import type { SessionUser } from "@/lib/auth";
import type { Role } from "@/lib/types";
import { MobileNav } from "./mobile-nav";
import { RealtimeRefresh } from "./realtime-refresh";
import { ShellProvider } from "./shell-context";
import { Sidebar } from "./sidebar";
import { TimezoneSync } from "./timezone-sync";

const realtimeTables: Record<Role, string[]> = {
  student: [
    "live_classes",
    "assignments",
    "submissions",
    "grades",
    "attendance",
    "enrollments",
    "lesson_progress",
    "study_plans",
    "study_goals",
    "study_streaks",
    "student_achievements",
    "announcements",
    "resources",
  ],
  teacher: [
    "live_classes",
    "assignments",
    "submissions",
    "grades",
    "attendance",
    "enrollments",
    "lesson_progress",
    "course_teachers",
    "announcements",
    "resources",
  ],
  admin: [
    "courses",
    "course_teachers",
    "enrollments",
    "live_classes",
    "assignments",
    "submissions",
    "grades",
    "attendance",
    "announcements",
    "resources",
  ],
};

/** Shared dashboard chrome for every role: sidebar, content area, bottom nav. */
export async function AppShell({ user, children }: { user: SessionUser; children: ReactNode }) {
  const supabase = await createClient();
  const { count } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .eq("is_read", false);

  return (
    <ShellProvider
      value={{
        user: {
          id: user.id,
          name: user.profile.full_name || user.email,
          email: user.email,
          avatarUrl: user.profile.avatar_url,
          role: user.profile.role,
          timeZone: user.timeZone,
        },
        unreadNotifications: count ?? 0,
      }}
    >
      <div className="flex min-h-dvh bg-background">
        <Sidebar />
        <main className="min-w-0 flex-1">
          <div className="mx-auto w-full max-w-[1320px] px-5 pb-28 pt-6 sm:px-6 md:px-8 md:pb-10 md:pt-7">
            {children}
          </div>
        </main>
        <MobileNav />
      </div>
      <RealtimeRefresh tables={realtimeTables[user.profile.role]} channel={user.id} />
      <TimezoneSync userId={user.id} current={user.timeZone} />
    </ShellProvider>
  );
}
