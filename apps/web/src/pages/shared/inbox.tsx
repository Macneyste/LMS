import { Link, useNavigate, useSearchParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellOff, BookOpen, CheckCheck, ClipboardList, FolderOpen, Megaphone, Search, Trash2, Users } from "lucide-react";
import { ANNOUNCEMENT_AUDIENCES } from "@learnova/constants";
import type { AppNotification } from "@learnova/shared-types";
import { notificationIcon } from "@/components/layout/notification-button";
import { PageHeader } from "@/components/layout/page-header";
import { roleHref, useShell } from "@/components/layout/shell-context";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import { QueryState } from "@/components/ui/query-state";
import { SubmitButton } from "@/components/ui/submit-button";
import { TabLinks } from "@/components/ui/tabs";
import { api, errorMessage, fieldErrors } from "@/lib/api";
import { dateKey, formatDate, relativeTime, todayKey, shiftDateKey } from "@/lib/dates";
import { toSuggestions, type Suggestion } from "@/lib/search";
import { cn, humanize } from "@/lib/utils";

export function NotificationsPage() {
  const { user } = useShell();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [params] = useSearchParams();
  const unreadOnly = params.get("filter") === "unread";
  const base = `/${user.segment}/notifications`;
  const list = useQuery({ queryKey: ["notifications", "list", unreadOnly], queryFn: () => api.notifications.list({ pageSize: 100, unread: unreadOnly ? "true" : undefined }) });
  const refresh = () => qc.invalidateQueries({ queryKey: ["notifications"] });
  const readAll = useMutation({ mutationFn: api.notifications.readAll, onSuccess: refresh });
  const read = useMutation({ mutationFn: api.notifications.read, onSuccess: refresh });
  const remove = useMutation({ mutationFn: api.notifications.remove, onSuccess: refresh });
  const tz = user.timeZone;
  const today = todayKey(tz);
  const yesterday = shiftDateKey(today, -1);

  const open = (n: AppNotification) => {
    if (!n.readAt) read.mutate(n.id);
    const href = roleHref(user.segment, n.link);
    if (href) navigate(href);
  };

  return (
    <>
      <PageHeader title="Notifications" subtitle="Updates about your classes and coursework" backHref={`/${user.segment}/dashboard`} />
      <div className="max-w-3xl">
        <QueryState query={list}>
          {(page) => {
            const unread = (page.meta as { unread?: number }).unread ?? page.data.filter((n) => !n.readAt).length;
            const groups = new Map<string, AppNotification[]>();
            for (const n of page.data) {
              const key = dateKey(n.createdAt, tz);
              const label = key === today ? "Today" : key === yesterday ? "Yesterday" : formatDate(n.createdAt, tz);
              groups.set(label, [...(groups.get(label) ?? []), n]);
            }
            return (
              <>
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <TabLinks
                    tabs={[
                      { label: "All", href: base, active: !unreadOnly },
                      { label: "Unread", href: `${base}?filter=unread`, active: unreadOnly, count: unread },
                    ]}
                  />
                  <Button variant="outline" size="sm" disabled={!unread || readAll.isPending} onClick={() => readAll.mutate()}>
                    <CheckCheck className="h-4 w-4" /> Mark all read
                  </Button>
                </div>
                {page.data.length === 0 ? (
                  <EmptyState icon={<BellOff />} title={unreadOnly ? "You're all caught up" : "No notifications yet"} />
                ) : (
                  <div className="space-y-6">
                    {[...groups.entries()].map(([label, items]) => (
                      <section key={label}>
                        <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-muted">{label}</h2>
                        <ul className="space-y-2.5">
                          {items.map((n) => {
                            const Icon = notificationIcon[n.type];
                            return (
                              <li key={n.id}>
                                <div className={cn("group flex items-start gap-3.5 rounded-2xl border p-3.5 transition-colors", n.readAt ? "border-line/70 bg-card" : "border-primary/20 bg-primary-50/70")}>
                                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-light text-primary">
                                    <Icon className="h-[18px] w-[18px]" />
                                  </span>
                                  <button type="button" onClick={() => open(n)} className="min-w-0 flex-1 text-left">
                                    <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                                      {n.title}
                                      {!n.readAt ? <span className="h-2 w-2 shrink-0 rounded-full bg-primary" aria-label="Unread" /> : null}
                                    </p>
                                    {n.body ? <p className="mt-0.5 line-clamp-2 text-[13px] text-ink-soft">{n.body}</p> : null}
                                    <p className="mt-1 text-[11px] text-muted">
                                      {humanize(n.type)} · {relativeTime(n.createdAt)}
                                    </p>
                                  </button>
                                  <button
                                    type="button"
                                    aria-label="Delete notification"
                                    disabled={remove.isPending}
                                    onClick={() => remove.mutate(n.id)}
                                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted opacity-100 hover:bg-danger-light hover:text-danger md:opacity-0 md:group-hover:opacity-100 md:focus:opacity-100"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      </section>
                    ))}
                  </div>
                )}
              </>
            );
          }}
        </QueryState>
      </div>
    </>
  );
}

type Announcement = { id: string; title: string; body: string; audience: string; publishedAt: string; author: { id: string; fullName: string } | null; course: { id: string; title: string } | null };

function AnnouncementForm() {
  const { user } = useShell();
  const qc = useQueryClient();
  const courses = useQuery({ queryKey: ["courses", "manageable"], queryFn: () => api.courses.list({ pageSize: 100 }), select: (p) => p.data });
  const create = useMutation({
    mutationFn: (body: object) => api.announcements.create(body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["announcements"] }),
  });
  const errors = fieldErrors(create.error);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const d = new FormData(form);
        create.mutate(
          { title: String(d.get("title")), body: String(d.get("body")), courseId: String(d.get("courseId")) || null, audience: String(d.get("audience") ?? "EVERYONE") },
          { onSuccess: () => form.reset() },
        );
      }}
    >
      <FormMessage state={create.isError ? { ok: false, message: Object.keys(errors).length ? "Please correct the highlighted fields." : errorMessage(create.error) } : create.isSuccess ? { ok: true, message: "Announcement published." } : null} />
      <Field label={user.role === "ADMIN" ? "Course (optional)" : "Course"} htmlFor="an-course" errors={errors.courseId}>
        <Select id="an-course" name="courseId" defaultValue={user.role === "TEACHER" ? courses.data?.[0]?.id : ""} key={courses.data?.length}>
          {user.role === "ADMIN" ? <option value="">Whole institution</option> : null}
          {(courses.data ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </Select>
      </Field>
      {user.role === "ADMIN" ? (
        <Field label="Audience" htmlFor="an-audience">
          <Select id="an-audience" name="audience" defaultValue="EVERYONE">
            {ANNOUNCEMENT_AUDIENCES.map((a) => (
              <option key={a} value={a}>
                {humanize(a)}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
      <Field label="Title" htmlFor="an-title" errors={errors.title}>
        <Input id="an-title" name="title" required maxLength={160} />
      </Field>
      <Field label="Message" htmlFor="an-body" errors={errors.body}>
        <Textarea id="an-body" name="body" rows={5} required maxLength={10_000} />
      </Field>
      <SubmitButton className="w-full" pending={create.isPending} pendingLabel="Publishing…">
        Publish announcement
      </SubmitButton>
    </form>
  );
}

export function AnnouncementsPage() {
  const { user } = useShell();
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["announcements", "all"], queryFn: () => api.announcements.list({ pageSize: 50 }), select: (p) => p.data as unknown as Announcement[] });
  const remove = useMutation({ mutationFn: (id: string) => api.http.delete(`/announcements/${id}`), onSuccess: () => qc.invalidateQueries({ queryKey: ["announcements"] }) });
  const staff = user.role !== "STUDENT";
  return (
    <>
      <PageHeader title="Announcements" subtitle="News from your institution and courses" backHref={`/${user.segment}/dashboard`} />
      <div className={cn("grid gap-5", staff && "lg:grid-cols-3")}>
        <div className={cn(staff && "lg:col-span-2")}>
          <QueryState query={list}>
            {(rows) =>
              rows.length === 0 ? (
                <EmptyState icon={<Megaphone />} title="No announcements yet" />
              ) : (
                <ul className="space-y-3">
                  {rows.map((a) => (
                    <li key={a.id} className="rounded-2xl border border-line/70 bg-card p-4 shadow-card">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-ink">{a.title}</p>
                          <p className="text-xs text-muted">
                            {[a.course?.title ?? "Everyone", a.author?.fullName, relativeTime(a.publishedAt)].filter(Boolean).join(" · ")}
                          </p>
                        </div>
                        {staff && (user.role === "ADMIN" || a.author?.id === user.id) ? (
                          <button type="button" aria-label="Delete announcement" onClick={() => window.confirm("Remove this announcement?") && remove.mutate(a.id)} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-danger-light hover:text-danger">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        ) : null}
                      </div>
                      <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-soft">{a.body}</p>
                    </li>
                  ))}
                </ul>
              )
            }
          </QueryState>
        </div>
        {staff ? (
          <Card className="h-fit p-5">
            <CardHeader title="New Announcement" />
            <div className="mt-4">
              <AnnouncementForm />
            </div>
          </Card>
        ) : null}
      </div>
    </>
  );
}

const groups: { type: Suggestion["type"]; label: string; Icon: typeof Search; cls: string }[] = [
  { type: "course", label: "Courses", Icon: BookOpen, cls: "bg-primary-light text-primary" },
  { type: "assignment", label: "Assignments", Icon: ClipboardList, cls: "bg-warning-light text-warning-600" },
  { type: "resource", label: "Resources", Icon: FolderOpen, cls: "bg-info-light text-info" },
  { type: "person", label: "People", Icon: Users, cls: "bg-success-light text-success-600" },
];

export function SearchPage() {
  const { user } = useShell();
  const [params] = useSearchParams();
  const q = params.get("q")?.trim() ?? "";
  const result = useQuery({ queryKey: ["search", q], queryFn: () => api.search(q, 20), enabled: q.length >= 2 });
  return (
    <>
      <PageHeader title="Search" subtitle={q ? `Results for “${q}”` : "Search courses, assignments, resources and people"} backHref={`/${user.segment}/dashboard`} />
      {q.length < 2 ? (
        <EmptyState icon={<Search />} title="Type at least two characters" description="Use the search box at the top of the page." />
      ) : (
        <QueryState query={result}>
          {(r) => {
            const items = toSuggestions(r, user.segment);
            if (!items.length) return <EmptyState icon={<Search />} title="No matches" description="Try a different word." />;
            return (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                {groups.map(({ type, label, Icon, cls }) => {
                  const list = items.filter((i) => i.type === type);
                  if (!list.length) return null;
                  return (
                    <section key={type} className="rounded-card border border-line/70 bg-card p-4 shadow-card">
                      <h2 className="mb-2 px-1 text-sm font-semibold text-ink">
                        {label} <span className="text-muted">({list.length})</span>
                      </h2>
                      <ul>
                        {list.map((i) => (
                          <li key={`${i.type}-${i.id}`}>
                            <Link to={i.href} className="flex items-center gap-3 rounded-xl p-2 hover:bg-primary-50">
                              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${cls}`}>
                                <Icon className="h-4 w-4" />
                              </span>
                              <span className="min-w-0">
                                <span className="block truncate text-sm font-medium text-ink">{i.title}</span>
                                {i.subtitle ? <span className="block truncate text-xs text-muted">{i.subtitle}</span> : null}
                              </span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </section>
                  );
                })}
              </div>
            );
          }}
        </QueryState>
      )}
    </>
  );
}
