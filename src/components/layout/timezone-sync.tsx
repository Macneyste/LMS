"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/**
 * First sign-in on a device: if the saved timezone is still the default UTC
 * and the browser reports something else, store the browser timezone so all
 * dates render locally. Users can change it later in Account Settings.
 */
export function TimezoneSync({ userId, current }: { userId: string; current: string }) {
  const router = useRouter();
  useEffect(() => {
    if (current !== "UTC") return;
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!detected || detected === "UTC") return;
    const key = `learnova:tz-synced:${userId}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
    const supabase = createClient();
    void supabase
      .from("user_settings")
      .update({ timezone: detected })
      .eq("user_id", userId)
      .then(({ error }) => {
        if (!error) router.refresh();
      });
  }, [userId, current, router]);
  return null;
}
