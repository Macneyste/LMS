import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { CalendarDays, CalendarPlus, ClipboardList, MapPin, NotebookPen, Trash2, Video } from "lucide-react";
import type { CalendarItem } from "@learnova/shared-types";
import { MonthCalendar } from "@/components/calendar/month-calendar";
import { CourseIcon } from "@/components/icons";
import { PageHeader } from "@/components/layout/page-header";
import { roleHref, useShell } from "@/components/layout/shell-context";
import { StatusDot } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Input, Select, Textarea, Toggle } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import { IconBox } from "@/components/ui/icon-box";
import { Modal } from "@/components/ui/modal";
import { QueryState } from "@/components/ui/query-state";
import { SubmitButton } from "@/components/ui/submit-button";
import { api } from "@/lib/api";
import { dateKey, dayBounds, formatDate, formatShortDate, formatTime, isoToLocalInput, isValidDateKey, localInputToIso, monthBounds, todayKey } from "@/lib/dates";
import { err, useApiForm } from "@/lib/forms";
import { humanize } from "@/lib/utils";

const sourceIcon = { liveClass: Video, assignment: ClipboardList, studyPlan: NotebookPen, event: CalendarDays } as const;

function EventList({ events, timeZone, showDate, emptyTitle, onEdit }: { events: CalendarItem[]; timeZone: string; showDate?: boolean; emptyTitle: string; onEdit: (e: CalendarItem) => void }) {
  const { user } = useShell();
  if (events.length === 0) return <EmptyState icon={<CalendarDays />} title={emptyTitle} />;
  return (
    <ul className="space-y-3">
      {events.map((e) => {
        const href = roleHref(user.segment, e.link === "/planner" ? "/planner" : e.link);
        const Icon = sourceIcon[e.source];
        const extra = e as CalendarItem & { location?: string; type?: string };
        const body = (
          <>
            <IconBox tone={e.course?.color ?? e.color}>{e.course ? <CourseIcon icon={e.course.icon} /> : <Icon />}</IconBox>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink">{e.title}</p>
              <p className="truncate text-xs text-muted">
                {showDate ? `${formatShortDate(e.start, timeZone)} · ` : ""}
                {e.allDay ? "All day" : formatTime(e.start, timeZone)}
                {!e.allDay && e.end !== e.start ? ` – ${formatTime(e.end, timeZone)}` : ""}
                {e.source === "assignment" && e.course ? ` · ${e.course.title}` : ""}
                {extra.location ? (
                  <>
                    {" · "}
                    <MapPin className="inline h-3 w-3" /> {extra.location}
                  </>
                ) : null}
              </p>
            </div>
            {e.source === "liveClass" && e.status === "LIVE" ? <StatusDot tone="green">Live</StatusDot> : null}
            {e.source === "assignment" ? <StatusDot tone="orange">Due</StatusDot> : null}
            {e.source === "event" && extra.type && extra.type !== "PERSONAL" ? <StatusDot tone="purple">{humanize(extra.type)}</StatusDot> : null}
          </>
        );
        const cls = "flex w-full items-center gap-3.5 rounded-2xl border border-line/70 bg-card p-3.5 text-left shadow-card transition-colors hover:border-line-strong";
        return (
          <li key={`${e.source}-${e.id}`}>
            {href ? (
              <Link to={href} className={cls}>
                {body}
              </Link>
            ) : e.editable ? (
              <button type="button" onClick={() => onEdit(e)} className={cls}>
                {body}
              </button>
            ) : (
              <div className={cls}>{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

const eventForm = z
  .object({
    title: z.string().trim().min(1, "Title is required").max(160),
    type: z.enum(["PERSONAL", "EXAM", "HOLIDAY", "REMINDER", "OTHER"]),
    courseId: z.string(),
    start: z.string().min(1, "Choose a start"),
    end: z.string().min(1, "Choose an end"),
    allDay: z.boolean(),
    location: z.string().max(160),
    description: z.string().max(2000),
  })
  .refine((v) => v.end >= v.start, { message: "End must be after the start", path: ["end"] });

function EventDialog({ open, onClose, date, existing }: { open: boolean; onClose: () => void; date: string; existing: CalendarItem | null }) {
  const { user } = useShell();
  const tz = user.timeZone;
  const qc = useQueryClient();
  const courses = useQuery({ queryKey: ["courses", "manageable"], queryFn: () => api.courses.list({ pageSize: 100 }), select: (p) => p.data, enabled: open && user.role !== "STUDENT" });
  const extra = existing as (CalendarItem & { type?: string; location?: string; description?: string }) | null;
  const form = useApiForm(eventForm, {
    values: {
      title: existing?.title ?? "",
      type: (extra?.type as z.infer<typeof eventForm>["type"]) ?? "PERSONAL",
      courseId: existing?.course?.id ?? "",
      start: existing ? isoToLocalInput(existing.start, tz) : `${date}T09:00`,
      end: existing ? isoToLocalInput(existing.end, tz) : `${date}T10:00`,
      allDay: existing?.allDay ?? false,
      location: extra?.location ?? "",
      description: extra?.description ?? "",
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["calendar"] });
  const remove = useMutation({ mutationFn: () => api.calendar.deleteEvent(existing!.id), onSuccess: () => (refresh(), onClose()) });
  const onSubmit = form.submit(async (v) => {
    const body = {
      title: v.title,
      type: v.type,
      startsAt: localInputToIso(v.start, tz),
      endsAt: localInputToIso(v.end, tz),
      allDay: v.allDay,
      location: v.location.trim() || null,
      description: v.description.trim() || null,
    };
    if (existing) await api.calendar.updateEvent(existing.id, body);
    else await api.calendar.createEvent({ ...body, courseId: v.courseId || null });
    await refresh();
    onClose();
  });
  const types = user.role === "STUDENT" ? (["PERSONAL", "REMINDER", "OTHER"] as const) : (["PERSONAL", "EXAM", "HOLIDAY", "REMINDER", "OTHER"] as const);

  return (
    <Modal open={open} onClose={onClose} title={existing ? "Edit event" : "Add event"}>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormMessage state={form.status} />
        <Field label="Title" htmlFor="ev-title" errors={err(form, "title")}>
          <Input id="ev-title" {...form.register("title")} />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Type" htmlFor="ev-type">
            <Select id="ev-type" {...form.register("type")}>
              {types.map((t) => (
                <option key={t} value={t}>
                  {humanize(t)}
                </option>
              ))}
            </Select>
          </Field>
          {user.role !== "STUDENT" && !existing ? (
            <Field label="Course" htmlFor="ev-course" hint={user.role === "ADMIN" ? "Leave empty for an institution-wide exam or holiday." : undefined}>
              <Select id="ev-course" {...form.register("courseId")}>
                <option value="">{user.role === "ADMIN" ? "Everyone" : "Only me"}</option>
                {(courses.data ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Starts" htmlFor="ev-start" errors={err(form, "start") ?? err(form, "startsAt")}>
            <Input id="ev-start" type="datetime-local" {...form.register("start")} />
          </Field>
          <Field label="Ends" htmlFor="ev-end" errors={err(form, "end") ?? err(form, "endsAt")}>
            <Input id="ev-end" type="datetime-local" {...form.register("end")} />
          </Field>
        </div>
        <Toggle label="All day" {...form.register("allDay")} />
        <Field label="Location" htmlFor="ev-location">
          <Input id="ev-location" {...form.register("location")} />
        </Field>
        <Field label="Notes" htmlFor="ev-description">
          <Textarea id="ev-description" rows={3} {...form.register("description")} />
        </Field>
        <div className="flex flex-wrap justify-between gap-3">
          {existing ? (
            <Button type="button" variant="ghost" className="text-danger" disabled={remove.isPending} onClick={() => window.confirm("Delete this event?") && remove.mutate()}>
              <Trash2 className="h-4 w-4" /> Delete
            </Button>
          ) : (
            <span />
          )}
          <SubmitButton pending={form.formState.isSubmitting} pendingLabel="Saving…">
            {existing ? "Save changes" : "Add event"}
          </SubmitButton>
        </div>
      </form>
    </Modal>
  );
}

export function CalendarPage() {
  const { user } = useShell();
  const tz = user.timeZone;
  const [params] = useSearchParams();
  const [dialog, setDialog] = useState<{ open: boolean; existing: CalendarItem | null }>({ open: false, existing: null });
  const today = todayKey(tz);
  const dateParam = params.get("date");
  const monthParam = params.get("month");
  const month = monthParam && /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : (isValidDateKey(dateParam) ? dateParam : today).slice(0, 7);
  const selected = isValidDateKey(dateParam) && dateParam.startsWith(month) ? dateParam : month === today.slice(0, 7) ? today : `${month}-01`;
  const bounds = monthBounds(`${month}-01`, tz);
  const monthQuery = useQuery({
    queryKey: ["calendar", month],
    queryFn: () => api.calendar.feed({ from: bounds.start.toISOString(), to: bounds.end.toISOString() }),
  });
  const upcoming = useQuery({
    queryKey: ["calendar", "upcoming", today],
    queryFn: () => api.calendar.feed({ from: new Date().toISOString(), to: new Date(Date.now() + 14 * 86_400_000).toISOString() }),
    select: (items) => items.filter((i) => new Date(i.end).getTime() >= Date.now()).slice(0, 5),
  });

  return (
    <>
      <PageHeader
        title="Calendar"
        subtitle="Classes, deadlines and events in one place"
        backHref={`/${user.segment}/dashboard`}
        action={
          <Button size="sm" onClick={() => setDialog({ open: true, existing: null })}>
            <CalendarPlus className="h-4 w-4" /> Add event
          </Button>
        }
      />
      <QueryState query={monthQuery}>
        {(items) => {
          const eventDays = new Set(items.map((e) => dateKey(e.start, tz)));
          const dayEvents = items.filter((e) => dateKey(e.start, tz) === selected);
          return (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
              <Card className="p-5 lg:col-span-3">
                <MonthCalendar month={month} selected={selected} today={today} eventDays={eventDays} basePath={`/${user.segment}/calendar`} />
              </Card>
              <div className="space-y-6 lg:col-span-2">
                <section>
                  <h2 className="mb-3 text-base font-semibold text-ink">{selected === today ? "Today" : formatDate(dayBounds(selected, tz).start, tz)}</h2>
                  <EventList events={dayEvents} timeZone={tz} emptyTitle="No events on this day" onEdit={(e) => setDialog({ open: true, existing: e })} />
                </section>
                <section>
                  <h2 className="mb-3 text-base font-semibold text-ink">Upcoming</h2>
                  <EventList events={upcoming.data ?? []} timeZone={tz} showDate emptyTitle="Nothing coming up" onEdit={(e) => setDialog({ open: true, existing: e })} />
                </section>
              </div>
            </div>
          );
        }}
      </QueryState>
      <EventDialog open={dialog.open} existing={dialog.existing} date={selected} onClose={() => setDialog({ open: false, existing: null })} />
    </>
  );
}
