import type { Metadata } from "next";
import { CalendarView } from "@/components/calendar/calendar-view";
import { Fab } from "@/components/layout/fab";
import { PageHeader } from "@/components/layout/page-header";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Calendar" };

export default async function Page({ searchParams }: { searchParams: Promise<{ month?: string; date?: string }> }) {
  const user = await requireRole("teacher");
  const { month, date } = await searchParams;
  const supabase = await createClient();
  return (
    <>
      <PageHeader title="Calendar" subtitle="Classes and assignment deadlines" backHref="/teacher/dashboard" />
      <CalendarView supabase={supabase} role="teacher" userId={user.id} timeZone={user.timeZone} month={month} date={date} />
      <Fab href={`/teacher/live-classes/new${date ? `?date=${date}` : ""}`} label="Schedule class" />
    </>
  );
}
