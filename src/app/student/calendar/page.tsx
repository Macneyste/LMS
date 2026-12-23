import type { Metadata } from "next";
import { CalendarView } from "@/components/calendar/calendar-view";
import { Fab } from "@/components/layout/fab";
import { PageHeader } from "@/components/layout/page-header";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Calendar" };

export default async function StudentCalendar({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; date?: string }>;
}) {
  const user = await requireRole("student");
  const { month, date } = await searchParams;
  const supabase = await createClient();
  return (
    <>
      <PageHeader title="Calendar" subtitle="Classes, deadlines and study sessions" backHref="/student/dashboard" />
      <CalendarView supabase={supabase} role="student" userId={user.id} timeZone={user.timeZone} month={month} date={date} />
      <Fab href={`/student/planner/new${date ? `?date=${date}` : ""}`} label="Add study plan" />
    </>
  );
}
