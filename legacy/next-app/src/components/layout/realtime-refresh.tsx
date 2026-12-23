"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";

/**
 * Re-renders the current route when any of the given tables change.
 * Supabase Realtime enforces RLS, so users only receive events for rows
 * they are allowed to see. Bursts of events are debounced into one refresh.
 */
export function RealtimeRefresh({ tables, channel }: { tables: string[]; channel: string }) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const key = tables.join(",");

  useEffect(() => {
    const supabase = createClient();
    let realtime = supabase.channel(`refresh:${channel}`);
    for (const table of key.split(",")) {
      realtime = realtime.on("postgres_changes", { event: "*", schema: "public", table }, () => {
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => router.refresh(), 600);
      });
    }
    realtime.subscribe();
    return () => {
      if (timer.current) clearTimeout(timer.current);
      supabase.removeChannel(realtime);
    };
  }, [key, channel, router]);

  return null;
}
