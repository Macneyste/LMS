import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { Archive, CalendarClock, CalendarDays, CalendarPlus, Check, CheckCircle2, Clock3, MoreVertical, Pencil, RotateCcw, SkipForward, Target, Trash2, Video } from "lucide-react";
import { STUDY_PLAN_KINDS } from "@learnova/constants";
import type { StudyGoal, StudyPlan } from "@learnova/shared-types";
import { studyGoalSchema } from "@learnova/validation";
import { RingProgress } from "@/components/charts/arc-gauge";
import { StudyGoalsCard } from "@/components/dashboard/study-goals-card";
import { Fab } from "@/components/layout/fab";
import { PageHeader } from "@/components/layout/page-header";
import { useShell } from "@/components/layout/shell-context";
import { DaySelector } from "@/components/planner/day-selector";
import { StatusDot } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dropdown, menuItemClass } from "@/components/ui/dropdown";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import { ProgressBar } from "@/components/ui/progress-bar";
import { QueryState } from "@/components/ui/query-state";
import { SubmitButton } from "@/components/ui/submit-button";
import { TabLinks } from "@/components/ui/tabs";
import { api, errorMessage } from "@/lib/api";
import { daysUntilKey, formatDate, formatDateTime, formatInZone, formatTime, isoToLocalInput, isValidDateKey, localInputToIso, todayKey } from "@/lib/dates";
import { err, useApiForm } from "@/lib/forms";
import { cn, humanize, percent, pluralize, toneOf } from "@/lib/utils";

/** Show the celebration screen when a response says a goal was completed or a badge was earned. */
function useCelebrate() {
  const navigate = useNavigate();
  return (result: { celebrate?: boolean; achievements?: unknown[] } | undefined) => {
    if (result?.celebrate || (result?.achievements && result.achievements.length > 0)) navigate("/student/achievements/celebrate");
  };
}

function usePlanInvalidation() {
  const qc = useQueryClient();
  return () => {
    for (const key of ["study-plans", "study-goals", "dashboard", "progress", "achievements", "calendar"]) void qc.invalidateQueries({ queryKey: [key] });
  };
}

function PlanCheck({ plan }: { plan: StudyPlan }) {
  const refresh = usePlanInvalidation();
  const celebrate = useCelebrate();
  const done = plan.status === "COMPLETED";
  const toggle = useMutation({
    mutationFn: () => (done ? api.planner.updatePlan(plan.id, { status: "PLANNED" }) : api.planner.completePlan(plan.id)),
    onSuccess: (result) => {
      refresh();
      if (!done) celebrate(result);
    },
  });
  return (
    <button
      type="button"
      disabled={toggle.isPending}
      onClick={() => toggle.mutate()}
      aria-label={done ? "Mark as not done" : "Mark as done"}
      aria-pressed={done}
      className={cn(
        "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors disabled:opacity-60",
        done ? "border-success bg-success text-white" : "border-line-strong text-transparent hover:border-success",
      )}
    >
      <Check className="h-3.5 w-3.5" strokeWidth={3} />
    </button>
  );
}

function PlanMenu({ plan }: { plan: StudyPlan }) {
  const refresh = usePlanInvalidation();
  const update = useMutation({ mutationFn: (status: "PLANNED" | "SKIPPED") => api.planner.updatePlan(plan.id, { status }), onSuccess: refresh });
  const remove = useMutation({ mutationFn: () => api.planner.deletePlan(plan.id), onSuccess: refresh });
  return (
    <Dropdown
      label="Plan actions"
      trigger={({ toggle }) => (
        <button type="button" onClick={toggle} aria-label="Plan actions" className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-primary-50 hover:text-ink">
          <MoreVertical className="h-4 w-4" />
        </button>
      )}
    >
      {(close) => (
        <>
          <Link to={`/student/planner/${plan.id}/edit`} className={menuItemClass} onClick={close}>
            <Pencil /> Edit
          </Link>
          {plan.status === "PLANNED" ? (
            <button type="button" className={menuItemClass} onClick={() => (close(), update.mutate("SKIPPED"))}>
              <SkipForward /> Skip
            </button>
          ) : (
            <button type="button" className={menuItemClass} onClick={() => (close(), update.mutate("PLANNED"))}>
              <RotateCcw /> Mark as planned
            </button>
          )}
          <button
            type="button"
            className={cn(menuItemClass, "text-danger hover:text-danger [&>svg]:text-danger")}
            onClick={() => {
              close();
              if (window.confirm("Delete this study plan?")) remove.mutate();
            }}
          >
            <Trash2 /> Delete
          </button>
        </>
      )}
    </Dropdown>
  );
}

export function StudentPlannerPage() {
  const { user } = useShell();
  const tz = user.timeZone;
  const [params] = useSearchParams();
  const today = todayKey(tz);
  const selected = isValidDateKey(params.get("date")) ? params.get("date")! : today;
  const plans = useQuery({ queryKey: ["study-plans", { date: selected }], queryFn: () => api.planner.plans({ date: selected }) });
  const goals = useQuery({ queryKey: ["study-goals", "ACTIVE"], queryFn: () => api.planner.goals("ACTIVE") });
  const heading = selected === today ? "Today's Plan" : formatInZone(`${selected}T12:00:00Z`, "EEEE, d MMMM", "UTC");

  return (
    <>
      <PageHeader
        title="Study Planner"
        subtitle="Plan your study sessions around your classes"
        backHref="/student/dashboard"
        action={
          <ButtonLink to={`/student/planner/new?date=${selected}`} size="sm">
            <CalendarPlus className="h-4 w-4" /> New plan
          </ButtonLink>
        }
        mobileAction={
          <Link to={`/student/calendar?date=${selected}`} aria-label="Open calendar" className="flex h-10 w-10 items-center justify-center rounded-xl text-ink hover:bg-primary-50">
            <CalendarDays className="h-5 w-5" />
          </Link>
        }
      />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card className="p-4 sm:p-5">
            <div className="mb-4 flex items-center justify-between">
              <p className="text-[15px] font-semibold text-ink">{formatInZone(`${selected}T12:00:00Z`, "MMMM yyyy", "UTC")}</p>
              {selected !== today ? (
                <Link to="/student/planner" className="text-[13px] font-semibold text-primary hover:underline">
                  Today
                </Link>
              ) : null}
            </div>
            <DaySelector selected={selected} today={today} basePath="/student/planner" />
          </Card>

          <section>
            <QueryState query={plans}>
              {(entries) => {
                const planned = entries.filter((e) => e.source === "plan");
                const donePlans = planned.filter((e) => e.status === "COMPLETED").length;
                return (
                  <>
                    <div className="mb-3 flex items-center justify-between">
                      <h2 className="text-base font-semibold text-ink">{heading}</h2>
                      {planned.length ? (
                        <span className="text-xs font-medium text-muted">
                          {donePlans}/{planned.length} sessions done
                        </span>
                      ) : null}
                    </div>
                    {entries.length === 0 ? (
                      <EmptyState
                        icon={<CalendarDays />}
                        title="Nothing planned"
                        description="Add a study session to make the most of this day."
                        action={
                          <ButtonLink to={`/student/planner/new?date=${selected}`} size="sm">
                            Add study plan
                          </ButtonLink>
                        }
                      />
                    ) : (
                      <ol className="space-y-3">
                        {entries.map((e) => {
                          const tone = toneOf(e.course?.color);
                          const isClass = e.source === "liveClass";
                          const classStatus = (e as StudyPlan & { liveClass?: { status: string } }).liveClass?.status;
                          const done = isClass ? classStatus === "COMPLETED" : e.status === "COMPLETED";
                          return (
                            <li key={e.id} className="flex gap-3">
                              <div className="w-[62px] shrink-0 pt-3.5 text-right text-xs font-semibold text-ink-soft">{formatTime(e.startsAt, tz)}</div>
                              <div className={cn("relative flex min-w-0 flex-1 items-center gap-3 overflow-hidden rounded-2xl border border-line/70 bg-card p-3.5 pl-4 shadow-card", done && "opacity-70")}>
                                <span className={cn("absolute inset-y-0 left-0 w-1", tone.bar)} aria-hidden />
                                {isClass ? (
                                  <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full", tone.bg, tone.text)}>
                                    <Video className="h-3.5 w-3.5" />
                                  </span>
                                ) : (
                                  <PlanCheck plan={e} />
                                )}
                                <div className="min-w-0 flex-1">
                                  {isClass ? (
                                    <Link to={`/student/live-classes/${e.liveClassId}`} className="block truncate text-sm font-semibold text-ink hover:text-primary">
                                      {e.title}
                                    </Link>
                                  ) : (
                                    <p className={cn("truncate text-sm font-semibold text-ink", e.status === "COMPLETED" && "line-through decoration-muted")}>{e.title}</p>
                                  )}
                                  <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted">
                                    <Clock3 className="h-3 w-3 shrink-0" />
                                    {formatTime(e.startsAt, tz)} – {formatTime(e.endsAt, tz)}
                                    {e.course ? <span className="truncate"> · {e.course.title}</span> : null}
                                  </p>
                                </div>
                                {isClass ? (
                                  classStatus === "LIVE" ? (
                                    <StatusDot tone="green" pulse>
                                      Live
                                    </StatusDot>
                                  ) : classStatus === "SCHEDULED" ? (
                                    <span className="text-[11px] font-semibold text-info">Class</span>
                                  ) : (
                                    <span className="text-[11px] font-semibold text-muted">{humanize(classStatus)}</span>
                                  )
                                ) : (
                                  <>
                                    {e.status === "SKIPPED" ? <span className="text-[11px] font-semibold text-warning-600">Skipped</span> : null}
                                    <PlanMenu plan={e} />
                                  </>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ol>
                    )}
                  </>
                );
              }}
            </QueryState>
          </section>
        </div>
        <div className="space-y-5">
          <StudyGoalsCard goals={goals.data ?? []} />
          <Card className="hidden p-5 lg:block">
            <p className="text-sm font-semibold text-ink">Planning tip</p>
            <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
              Short, focused sessions right after a live class help you remember more. Tick sessions off to grow your study streak.
            </p>
          </Card>
        </div>
      </div>
      <Fab href={`/student/planner/new?date=${selected}`} label="Add study plan" />
    </>
  );
}

const planForm = z
  .object({
    title: z.string().trim().min(1, "Title is required").max(160),
    courseId: z.string(),
    kind: z.enum(STUDY_PLAN_KINDS),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date"),
    start: z.string().regex(/^\d{2}:\d{2}$/, "Choose a start time"),
    end: z.string().regex(/^\d{2}:\d{2}$/, "Choose an end time"),
    reminderMinutes: z.string(),
    notes: z.string().max(2000),
  })
  .refine((v) => v.end > v.start, { message: "End time must be after the start time", path: ["end"] });

function useStudentCourses() {
  return useQuery({ queryKey: ["courses", "mine"], queryFn: () => api.courses.list({ pageSize: 100 }), select: (p) => p.data });
}

function PlanForm({ plan, date }: { plan?: StudyPlan; date: string }) {
  const { user } = useShell();
  const tz = user.timeZone;
  const navigate = useNavigate();
  const refresh = usePlanInvalidation();
  const courses = useStudentCourses();
  const startLocal = plan ? isoToLocalInput(plan.startsAt, tz) : `${date}T16:00`;
  const endLocal = plan ? isoToLocalInput(plan.endsAt, tz) : `${date}T17:00`;
  const form = useApiForm(planForm, {
    defaultValues: {
      title: plan?.title ?? "",
      courseId: plan?.courseId ?? "",
      kind: plan?.kind ?? "STUDY",
      date: startLocal.slice(0, 10),
      start: startLocal.slice(11, 16),
      end: endLocal.slice(11, 16),
      reminderMinutes: plan?.reminderMinutes == null ? "" : String(plan.reminderMinutes),
      notes: plan?.notes ?? "",
    },
  });

  const onSubmit = form.submit(async (v) => {
    const body = {
      title: v.title,
      courseId: v.courseId || null,
      kind: v.kind,
      notes: v.notes.trim() || null,
      startsAt: localInputToIso(`${v.date}T${v.start}`, tz),
      endsAt: localInputToIso(`${v.date}T${v.end}`, tz),
      reminderMinutes: v.reminderMinutes === "" ? null : Number(v.reminderMinutes),
    };
    if (plan) await api.planner.updatePlan(plan.id, body);
    else await api.planner.createPlan(body);
    refresh();
    navigate(`/student/planner?date=${v.date}`);
  });

  return (
    <Card className="max-w-2xl p-5 sm:p-6">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormMessage state={form.status} />
        <Field label="Title" htmlFor="title" errors={err(form, "title")}>
          <Input id="title" placeholder="Revise binary trees" {...form.register("title")} />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Course" htmlFor="courseId" errors={err(form, "courseId")}>
            <Select id="courseId" {...form.register("courseId")}>
              <option value="">No course</option>
              {(courses.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Type" htmlFor="kind">
            <Select id="kind" {...form.register("kind")}>
              {STUDY_PLAN_KINDS.filter((k) => k !== "CLASS").map((k) => (
                <option key={k} value={k}>
                  {humanize(k)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Date" htmlFor="date" errors={err(form, "date")}>
            <Input id="date" type="date" {...form.register("date")} />
          </Field>
          <Field label="Start" htmlFor="start" errors={err(form, "start") ?? err(form, "startsAt")}>
            <Input id="start" type="time" {...form.register("start")} />
          </Field>
          <Field label="End" htmlFor="end" errors={err(form, "end") ?? err(form, "endsAt")}>
            <Input id="end" type="time" {...form.register("end")} />
          </Field>
        </div>
        <Field label="Reminder" htmlFor="reminderMinutes">
          <Select id="reminderMinutes" {...form.register("reminderMinutes")}>
            <option value="">No reminder</option>
            <option value="10">10 minutes before</option>
            <option value="30">30 minutes before</option>
            <option value="60">1 hour before</option>
            <option value="1440">1 day before</option>
          </Select>
        </Field>
        <Field label="Notes" htmlFor="notes" errors={err(form, "notes")}>
          <Textarea id="notes" rows={4} placeholder="What will you cover?" {...form.register("notes")} />
        </Field>
        <div className="flex gap-3">
          <SubmitButton pending={form.formState.isSubmitting} pendingLabel="Saving…">
            {plan ? "Save changes" : "Add to planner"}
          </SubmitButton>
          <ButtonLink to={`/student/planner?date=${date}`} variant="outline">
            Cancel
          </ButtonLink>
        </div>
      </form>
    </Card>
  );
}

export function StudentPlanNewPage() {
  const { user } = useShell();
  const [params] = useSearchParams();
  const date = isValidDateKey(params.get("date")) ? params.get("date")! : todayKey(user.timeZone);
  return (
    <>
      <PageHeader title="New study plan" backHref={`/student/planner?date=${date}`} />
      <PlanForm date={date} />
    </>
  );
}

export function StudentPlanEditPage() {
  const { planId = "" } = useParams();
  const plan = useQuery({ queryKey: ["study-plans", planId], queryFn: () => api.http.get<StudyPlan>(`/study-plans/${planId}`) });
  return (
    <>
      <PageHeader title="Edit study plan" backHref="/student/planner" />
      <QueryState query={plan}>{(p) => <PlanForm plan={p} date={p.startsAt.slice(0, 10)} />}</QueryState>
    </>
  );
}

const GOAL_TABS = [
  { key: "ACTIVE", label: "Active" },
  { key: "COMPLETED", label: "Completed" },
  { key: "ARCHIVED", label: "Archived" },
] as const;

export function StudentGoalsPage() {
  const { user } = useShell();
  const [params] = useSearchParams();
  const tab = GOAL_TABS.find((t) => t.key === params.get("tab")?.toUpperCase())?.key ?? "ACTIVE";
  const goals = useQuery({ queryKey: ["study-goals", "all"], queryFn: () => api.planner.goals() });

  return (
    <>
      <PageHeader
        title="Study Goals"
        subtitle="Set targets and track your progress"
        backHref="/student/planner"
        action={
          <ButtonLink to="/student/planner/goals/new" size="sm">
            New goal
          </ButtonLink>
        }
      />
      <QueryState query={goals}>
        {(all) => {
          const counts = { ACTIVE: 0, COMPLETED: 0, ARCHIVED: 0 } as Record<StudyGoal["status"], number>;
          for (const g of all) counts[g.status] += 1;
          const tracked = counts.ACTIVE + counts.COMPLETED;
          const completion = percent(counts.COMPLETED, tracked);
          const list = all.filter((g) => g.status === tab);
          return (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <Card className="flex items-center gap-5 p-5 lg:flex-col lg:items-stretch lg:text-center">
                <RingProgress value={completion} color="#6C5CE7" trackColor="#F0EEFF" className="h-28 w-28 shrink-0 lg:mx-auto lg:h-40 lg:w-40" label="Goal completion">
                  <span className="text-2xl font-bold text-ink lg:text-3xl">{completion}%</span>
                </RingProgress>
                <div>
                  <p className="text-base font-semibold text-ink">Goal completion</p>
                  <p className="mt-1 text-sm text-muted">
                    {counts.COMPLETED} of {tracked} goals completed
                  </p>
                </div>
              </Card>
              <section className="lg:col-span-2">
                <TabLinks full className="mb-4" tabs={GOAL_TABS.map((t) => ({ label: t.label, href: `/student/planner/goals?tab=${t.key.toLowerCase()}`, active: t.key === tab, count: counts[t.key] }))} />
                {list.length === 0 ? (
                  <EmptyState
                    icon={<Target />}
                    title={tab === "ACTIVE" ? "No active goals" : tab === "COMPLETED" ? "No completed goals yet" : "No archived goals"}
                    action={
                      tab === "ACTIVE" ? (
                        <ButtonLink to="/student/planner/goals/new" size="sm">
                          Create a goal
                        </ButtonLink>
                      ) : undefined
                    }
                  />
                ) : (
                  <ul className="space-y-3">
                    {list.map((g) => {
                      const left = g.targetDate ? daysUntilKey(g.targetDate.slice(0, 10), user.timeZone) : null;
                      return (
                        <li key={g.id}>
                          <Link to={`/student/planner/goals/${g.id}`} className="group block rounded-2xl border border-line/70 bg-card p-4 shadow-card hover:border-primary/30">
                            <div className="flex items-start justify-between gap-3">
                              <p className="text-sm font-semibold text-ink group-hover:text-primary">{g.title}</p>
                              <span className={cn("text-sm font-semibold", g.status === "COMPLETED" ? "text-success-600" : "text-primary")}>{g.progress}%</span>
                            </div>
                            <ProgressBar value={g.progress} className="mt-2.5" barClassName={g.status === "COMPLETED" ? "bg-success" : undefined} label={g.title} />
                            <div className="mt-2 flex justify-between text-xs text-muted">
                              <span>
                                {g.currentValue} / {g.targetValue} {g.unit}
                              </span>
                              <span>
                                {g.status === "ACTIVE" && left != null && left < 0 ? (
                                  <span className="font-medium text-danger">Overdue</span>
                                ) : g.targetDate ? (
                                  `Target: ${formatDate(`${g.targetDate.slice(0, 10)}T12:00:00Z`, "UTC")}`
                                ) : null}
                              </span>
                            </div>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>
          );
        }}
      </QueryState>
      <Fab href="/student/planner/goals/new" label="New goal" />
    </>
  );
}

const goalForm = studyGoalSchema.extend({ courseId: z.string(), targetDate: z.string(), description: z.string().max(2000) });

function GoalForm({ goal }: { goal?: StudyGoal }) {
  const navigate = useNavigate();
  const refresh = usePlanInvalidation();
  const celebrate = useCelebrate();
  const courses = useStudentCourses();
  const form = useApiForm(goalForm, {
    defaultValues: {
      title: goal?.title ?? "",
      description: goal?.description ?? "",
      courseId: goal?.course?.id ?? "",
      unit: goal?.unit ?? "%",
      targetValue: goal?.targetValue ?? 100,
      currentValue: goal?.currentValue ?? 0,
      targetDate: goal?.targetDate?.slice(0, 10) ?? "",
    },
  });
  const onSubmit = form.submit(async (v) => {
    const body = { ...v, courseId: v.courseId || null, targetDate: v.targetDate || null, description: v.description.trim() || null };
    const saved = goal ? await api.planner.updateGoal(goal.id, body) : await api.planner.createGoal(body);
    refresh();
    navigate(`/student/planner/goals/${saved.id}`);
    celebrate(saved);
  });
  return (
    <Card className="max-w-2xl p-5 sm:p-6">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormMessage state={form.status} />
        <Field label="Goal" htmlFor="title" errors={err(form, "title")}>
          <Input id="title" placeholder="Complete all Data Structures lessons" {...form.register("title")} />
        </Field>
        <Field label="Description" htmlFor="description" errors={err(form, "description")}>
          <Textarea id="description" rows={3} {...form.register("description")} />
        </Field>
        <Field label="Course" htmlFor="courseId">
          <Select id="courseId" {...form.register("courseId")}>
            <option value="">No course</option>
            {(courses.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Current" htmlFor="currentValue" errors={err(form, "currentValue")}>
            <Input id="currentValue" type="number" min={0} step="any" {...form.register("currentValue")} />
          </Field>
          <Field label="Target" htmlFor="targetValue" errors={err(form, "targetValue")}>
            <Input id="targetValue" type="number" min={0} step="any" {...form.register("targetValue")} />
          </Field>
          <Field label="Unit" htmlFor="unit" errors={err(form, "unit")}>
            <Input id="unit" placeholder="%, hours, lessons" {...form.register("unit")} />
          </Field>
        </div>
        <Field label="Target date" htmlFor="targetDate" errors={err(form, "targetDate")}>
          <Input id="targetDate" type="date" {...form.register("targetDate")} />
        </Field>
        <div className="flex gap-3">
          <SubmitButton pending={form.formState.isSubmitting} pendingLabel="Saving…">
            {goal ? "Save changes" : "Create goal"}
          </SubmitButton>
          <ButtonLink to={goal ? `/student/planner/goals/${goal.id}` : "/student/planner/goals"} variant="outline">
            Cancel
          </ButtonLink>
        </div>
      </form>
    </Card>
  );
}

function useGoal(goalId: string) {
  return useQuery({ queryKey: ["study-goals", "all"], queryFn: () => api.planner.goals(), select: (all) => all.find((g) => g.id === goalId) ?? null });
}

export function StudentGoalNewPage() {
  return (
    <>
      <PageHeader title="New goal" backHref="/student/planner/goals" />
      <GoalForm />
    </>
  );
}

export function StudentGoalEditPage() {
  const { goalId = "" } = useParams();
  const goal = useGoal(goalId);
  return (
    <>
      <PageHeader title="Edit goal" backHref={`/student/planner/goals/${goalId}`} />
      <QueryState query={goal}>{(g) => (g ? <GoalForm goal={g} /> : <EmptyState icon={<Target />} title="Goal not found" />)}</QueryState>
    </>
  );
}

export function StudentGoalDetailPage() {
  const { goalId = "" } = useParams();
  const { user } = useShell();
  const navigate = useNavigate();
  const refresh = usePlanInvalidation();
  const celebrate = useCelebrate();
  const goal = useGoal(goalId);
  const update = useMutation({
    mutationFn: (body: object) => api.planner.updateGoal(goalId, body),
    onSuccess: (g) => {
      refresh();
      celebrate(g);
    },
  });
  const remove = useMutation({
    mutationFn: () => api.planner.deleteGoal(goalId),
    onSuccess: () => {
      refresh();
      navigate("/student/planner/goals");
    },
  });

  return (
    <QueryState query={goal}>
      {(g) => {
        if (!g) return <EmptyState icon={<Target />} title="Goal not found" />;
        const done = g.status === "COMPLETED";
        const left = g.targetDate ? daysUntilKey(g.targetDate.slice(0, 10), user.timeZone) : null;
        return (
          <>
            <PageHeader
              title={g.title}
              backHref="/student/planner/goals"
              action={
                <ButtonLink to={`/student/planner/goals/${g.id}/edit`} variant="outline" size="sm">
                  <Pencil className="h-4 w-4" /> Edit
                </ButtonLink>
              }
            />
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <Card className="p-6 text-center">
                <RingProgress value={g.progress} color={done ? "#65C69A" : "#6C5CE7"} trackColor={done ? "#EAF7F1" : "#F0EEFF"} className="mx-auto h-44 w-44" label="Goal progress">
                  <span className="text-[32px] font-bold leading-none text-ink">{g.progress}%</span>
                  <span className="mt-1 text-xs text-muted">
                    {g.currentValue} / {g.targetValue} {g.unit}
                  </span>
                </RingProgress>
                <div className="mt-5 space-y-2 text-sm">
                  {g.targetDate ? (
                    <p className="flex items-center justify-center gap-2 text-ink-soft">
                      <CalendarClock className="h-4 w-4 text-muted" /> Target: {formatDate(`${g.targetDate.slice(0, 10)}T12:00:00Z`, "UTC")}
                    </p>
                  ) : null}
                  {done && g.completedAt ? (
                    <p className="flex items-center justify-center gap-2 font-medium text-success-600">
                      <CheckCircle2 className="h-4 w-4" /> Completed {formatDateTime(g.completedAt, user.timeZone)}
                    </p>
                  ) : g.status === "ACTIVE" && left != null ? (
                    <p className={left < 0 ? "font-medium text-danger" : "text-muted"}>
                      {left < 0 ? `${pluralize(-left, "day")} overdue` : left === 0 ? "Due today" : `${pluralize(left, "day")} left`}
                    </p>
                  ) : g.status === "ARCHIVED" ? (
                    <p className="text-muted">This goal is archived.</p>
                  ) : null}
                </div>
              </Card>
              <div className="space-y-5 lg:col-span-2">
                {g.status === "ACTIVE" ? (
                  <Card className="p-5 sm:p-6">
                    <h2 className="mb-4 text-base font-semibold text-ink">Update progress</h2>
                    <form
                      className="flex flex-wrap items-end gap-3"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const value = Number(new FormData(e.currentTarget).get("currentValue"));
                        update.mutate({ currentValue: value });
                      }}
                    >
                      <Field label={`Current (${g.unit})`} htmlFor="currentValue" className="w-40">
                        <Input id="currentValue" name="currentValue" type="number" min={0} max={g.targetValue * 10} step="any" defaultValue={g.currentValue} key={g.currentValue} />
                      </Field>
                      <SubmitButton pending={update.isPending}>Save progress</SubmitButton>
                      <Button type="button" variant="outline" disabled={update.isPending} onClick={() => update.mutate({ currentValue: g.targetValue })}>
                        <CheckCircle2 className="h-4 w-4" /> Mark complete
                      </Button>
                    </form>
                    {update.isError ? <p className="mt-3 text-sm text-danger">{errorMessage(update.error)}</p> : null}
                  </Card>
                ) : null}
                <Card className="p-5 sm:p-6">
                  <h2 className="mb-1 text-base font-semibold text-ink">Manage goal</h2>
                  <p className="mb-4 text-sm text-muted">Archived goals don&apos;t count towards your goal completion.</p>
                  <div className="flex flex-wrap gap-3">
                    {g.status === "ARCHIVED" ? (
                      <Button variant="outline" onClick={() => update.mutate({ status: "ACTIVE" })} disabled={update.isPending}>
                        <RotateCcw className="h-4 w-4" /> Restore
                      </Button>
                    ) : (
                      <Button variant="outline" onClick={() => update.mutate({ status: "ARCHIVED" })} disabled={update.isPending}>
                        <Archive className="h-4 w-4" /> Archive
                      </Button>
                    )}
                    <Button variant="danger" disabled={remove.isPending} onClick={() => window.confirm("Delete this goal permanently?") && remove.mutate()}>
                      <Trash2 className="h-4 w-4" /> Delete
                    </Button>
                  </div>
                </Card>
              </div>
            </div>
          </>
        );
      }}
    </QueryState>
  );
}
