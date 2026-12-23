import { Card } from "@/components/ui/card";
import { getCalendarEvents } from "@/lib/data/calendar";
import { dayBounds, formatDate, isValidDateKey, monthBounds, todayKey } from "@/lib/dates";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Role } from "@/lib/types";
import { EventList } from "./event-list";
import { MonthCalendar } from "./month-calendar";

/** Calendar page body shared by every role. */
export async function CalendarView({
  supabase,
  role,
  userId,
  timeZone,
  month: monthParam,
  date: dateParam,
}: {
  supabase: SupabaseClient;
  role: Role;
  userId: string;
  timeZone: string;
  month?: string;
  date?: string;
}) {
  const today = todayKey(timeZone);
  const month = monthParam && /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : (dateParam ?? today).slice(0, 7);
  const selected = isValidDateKey(dateParam) ? dateParam : month === today.slice(0, 7) ? today : `${month}-01`;
  const { start, end } = monthBounds(`${month}-01`, timeZone);
  const ctx = { role, userId, timeZone };

  const [monthEvents, upcoming] = await Promise.all([
    getCalendarEvents(supabase, start, end, ctx),
    getCalendarEvents(supabase, new Date(), new Date(Date.now() + 14 * 86_400_000), ctx),
  ]);
  const eventDays = new Set(monthEvents.map((e) => e.day));
  const dayEvents = monthEvents.filter((e) => e.day === selected);
  const { start: dayStart } = dayBounds(selected, timeZone);

  return (
    <div className="grid gap-5 lg:grid-cols-5">
      <Card className="p-5 lg:col-span-3">
        <MonthCalendar month={month} selected={selected} today={today} eventDays={eventDays} basePath={`/${role}/calendar`} />
      </Card>
      <div className="space-y-6 lg:col-span-2">
        <section>
          <h2 className="mb-3 text-base font-semibold text-ink">
            {selected === today ? "Today" : formatDate(dayStart, timeZone)}
          </h2>
          <EventList events={dayEvents} timeZone={timeZone} emptyTitle="No events on this day" />
        </section>
        <section>
          <h2 className="mb-3 text-base font-semibold text-ink">Upcoming</h2>
          <EventList events={upcoming.slice(0, 5)} timeZone={timeZone} showDate emptyTitle="Nothing coming up" />
        </section>
      </div>
    </div>
  );
}
