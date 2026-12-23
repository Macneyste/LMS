import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LiveKitRoom, VideoConference } from "@livekit/components-react";
import "@livekit/components-styles";
import { z } from "zod";
import { CalendarDays, CalendarPlus, Clock, Pencil, PlayCircle, Radio, Square, Upload, Users, Video, XCircle } from "lucide-react";
import type { JoinGrant, LiveClass } from "@learnova/shared-types";
import { videoSourceOf } from "@/components/courses/lesson-player";
import { CourseIcon } from "@/components/icons";
import { PageHeader } from "@/components/layout/page-header";
import { useShell } from "@/components/layout/shell-context";
import { Avatar } from "@/components/ui/avatar";
import { StatusDot } from "@/components/ui/badge";
import { Button, ButtonLink, buttonClasses } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FileUpload, type UploadedFile } from "@/components/ui/file-upload";
import { Field, Input, Select, Textarea, Toggle } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import { IconBox } from "@/components/ui/icon-box";
import { Modal } from "@/components/ui/modal";
import { QueryState } from "@/components/ui/query-state";
import { Spinner } from "@/components/ui/spinner";
import { SubmitButton } from "@/components/ui/submit-button";
import { TabLinks } from "@/components/ui/tabs";
import { api, errorMessage } from "@/lib/api";
import { formatDate, formatShortDate, formatTime, isoToLocalInput, localInputToIso, todayKey } from "@/lib/dates";
import { err, useApiForm } from "@/lib/forms";
import { humanize, shortTeacherName } from "@/lib/utils";
import { attendanceText } from "../student/progress";

const TABS = [
  { value: "upcoming", label: "Upcoming" },
  { value: "today", label: "Today" },
  { value: "past", label: "Recorded" },
] as const;

function ClassStatus({ c }: { c: Pick<LiveClass, "status"> }) {
  if (c.status === "LIVE")
    return (
      <StatusDot tone="red" pulse>
        Live Now
      </StatusDot>
    );
  if (c.status === "CANCELLED") return <StatusDot tone="gray">Cancelled</StatusDot>;
  if (c.status === "COMPLETED") return <StatusDot tone="gray">Completed</StatusDot>;
  return <StatusDot tone="green">Live Class</StatusDot>;
}

export function LiveClassesPage() {
  const { user } = useShell();
  const [params] = useSearchParams();
  const tab = TABS.find((t) => t.value === params.get("tab"))?.value ?? "upcoming";
  const staff = user.role !== "STUDENT";
  const list = useQuery({
    queryKey: ["live-classes", { scope: tab }],
    queryFn: () => api.liveClasses.list({ scope: tab, pageSize: 50, order: tab === "past" ? "desc" : "asc" }),
    select: (p) => p.data,
  });

  return (
    <>
      <PageHeader
        title="Live Classes"
        subtitle={staff ? "Schedule, start and review live sessions" : "Join live sessions and watch recordings"}
        backHref={`/${user.segment}/dashboard`}
        action={
          staff ? (
            <ButtonLink to={`/${user.segment}/live-classes/new`} size="sm">
              <CalendarPlus className="h-4 w-4" /> Schedule class
            </ButtonLink>
          ) : undefined
        }
      />
      <TabLinks full className="mb-5 md:inline-flex md:w-auto" tabs={TABS.map((t) => ({ label: t.label, href: `/${user.segment}/live-classes?tab=${t.value}`, active: t.value === tab }))} />
      <QueryState query={list}>
        {(items) =>
          items.length === 0 ? (
            <EmptyState icon={<Video />} title={tab === "today" ? "No classes today" : tab === "past" ? "No past classes yet" : "No upcoming classes"} className="rounded-card border border-line/70 bg-card" />
          ) : (
            <ul className="space-y-3">
              {items.map((item) => (
                <li key={item.id}>
                  <Link to={`/${user.segment}/live-classes/${item.id}`} className="flex items-center gap-4 rounded-card border border-line/70 bg-card p-4 shadow-card transition-shadow hover:shadow-pop">
                    <IconBox tone={item.course.color}>
                      <CourseIcon icon={item.course.icon} />
                    </IconBox>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink">{item.course.title}</p>
                      <p className="truncate text-xs text-muted">
                        {item.title} · {item.teacherName || shortTeacherName(item.teacher.fullName)}
                      </p>
                      <p className="mt-1 text-xs font-medium text-ink-soft">
                        {formatShortDate(item.startTime, user.timeZone)} · {formatTime(item.startTime, user.timeZone)} – {formatTime(item.endTime, user.timeZone)}
                      </p>
                    </div>
                    {tab === "past" && item.recordingCount > 0 ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
                        <PlayCircle className="h-4 w-4" /> Watch
                      </span>
                    ) : (
                      <ClassStatus c={item} />
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )
        }
      </QueryState>
    </>
  );
}

/** LiveKit video room. Only the short-lived token from the API reaches the browser. */
function LiveRoom({ grant, onLeave }: { grant: JoinGrant; onLeave: () => void }) {
  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-ink">
      <LiveKitRoom serverUrl={grant.url} token={grant.token} connect video={grant.canPublish} audio={grant.canPublish} onDisconnected={onLeave} data-lk-theme="default" className="h-full">
        <VideoConference />
      </LiveKitRoom>
    </div>
  );
}

function Recordings({ c }: { c: LiveClass }) {
  const qc = useQueryClient();
  const staff = c.isHost;
  const recordings = useQuery({ queryKey: ["live-classes", c.id, "recordings"], queryFn: () => api.liveClasses.recordings(c.id) });
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const refresh = () => qc.invalidateQueries({ queryKey: ["live-classes", c.id] });
  const add = useMutation({ mutationFn: () => api.liveClasses.addRecording(c.id, { fileId: files[0]!.id, publish: true }), onSuccess: () => (setFiles([]), refresh()) });
  const publish = useMutation({ mutationFn: (id: string) => api.http.post(`/recordings/${id}/publish`), onSuccess: refresh });
  const rows = (recordings.data ?? []) as { id: string; title: string; status: string; playbackUrl: string | null }[];
  if (!staff && rows.length === 0) return null;
  return (
    <Card className="p-5">
      <CardHeader title="Recordings" icon={<PlayCircle />} />
      <ul className="mt-3 space-y-4">
        {rows.map((r) => {
          const src = videoSourceOf(r.playbackUrl);
          return (
            <li key={r.id}>
              <div className="mb-2 flex items-center justify-between gap-3">
                <p className="text-sm font-medium text-ink">{r.title}</p>
                {staff && r.status !== "PUBLISHED" ? (
                  <Button size="sm" variant="secondary" disabled={publish.isPending} onClick={() => publish.mutate(r.id)}>
                    Publish
                  </Button>
                ) : (
                  <span className="text-xs text-muted">{humanize(r.status)}</span>
                )}
              </div>
              {src?.kind === "file" ? <video src={src.src} controls playsInline preload="metadata" className="aspect-video w-full rounded-xl bg-ink" /> : src ? <a href={src.src} target="_blank" rel="noreferrer" className="text-sm font-medium text-primary">Open recording</a> : null}
            </li>
          );
        })}
        {rows.length === 0 ? <li className="text-xs text-muted">No recordings yet.</li> : null}
      </ul>
      {staff ? (
        <div className="mt-4 space-y-3 border-t border-line pt-4">
          <FileUpload purpose="RECORDING" courseId={c.course.id} value={files} onChange={setFiles} label="Upload a recording" />
          {files.length ? (
            <Button size="sm" disabled={add.isPending} onClick={() => add.mutate()}>
              <Upload className="h-4 w-4" /> Publish recording
            </Button>
          ) : null}
          {add.isError ? <p className="text-xs text-danger">{errorMessage(add.error)}</p> : null}
        </div>
      ) : null}
    </Card>
  );
}

function Participants({ c }: { c: LiveClass }) {
  const query = useQuery({ queryKey: ["live-classes", c.id, "participants"], queryFn: () => api.liveClasses.participants(c.id), refetchInterval: c.status === "LIVE" ? 15_000 : false });
  const rows = (query.data ?? []) as { id: string; role: string; durationSeconds: number; leftAt: string | null; user: { fullName: string; avatarUrl: string | null } }[];
  return (
    <Card className="p-5">
      <CardHeader title={`Participants (${rows.length})`} icon={<Users />} />
      <ul className="mt-3 divide-y divide-line">
        {rows.map((p) => (
          <li key={p.id} className="flex items-center gap-3 py-2.5">
            <Avatar name={p.user.fullName} src={p.user.avatarUrl} size={32} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-ink">{p.user.fullName}</p>
              <p className="text-xs text-muted">
                {humanize(p.role)} · {Math.round(p.durationSeconds / 60)} min
              </p>
            </div>
            {c.status === "LIVE" && !p.leftAt ? <StatusDot tone="green">In class</StatusDot> : null}
          </li>
        ))}
        {rows.length === 0 ? <li className="py-3 text-xs text-muted">Nobody has joined yet.</li> : null}
      </ul>
    </Card>
  );
}

export function LiveClassDetailPage() {
  const { classId = "" } = useParams();
  const { user } = useShell();
  const tz = user.timeZone;
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [grant, setGrant] = useState<JoinGrant | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const query = useQuery({ queryKey: ["live-classes", classId], queryFn: () => api.liveClasses.get(classId), refetchInterval: 30_000 });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["live-classes"] });
    void qc.invalidateQueries({ queryKey: ["dashboard"] });
  };
  const join = useMutation({ mutationFn: () => (query.data?.isHost && query.data.status === "SCHEDULED" ? api.liveClasses.start(classId) : api.liveClasses.join(classId)), onSuccess: (g) => (setGrant(g), refresh()) });
  const leave = useMutation({ mutationFn: () => api.liveClasses.leave(classId), onSettled: refresh });
  const end = useMutation({ mutationFn: () => api.liveClasses.end(classId), onSuccess: refresh });
  const cancel = useMutation({ mutationFn: () => api.liveClasses.update(classId, { status: "CANCELLED" }), onSuccess: () => (setCancelOpen(false), refresh()) });
  const remove = useMutation({ mutationFn: () => api.liveClasses.remove(classId), onSuccess: () => (refresh(), navigate(`/${user.segment}/live-classes`)) });

  return (
    <QueryState query={query}>
      {(c) => {
        const open = c.status !== "COMPLETED" && c.status !== "CANCELLED";
        const canEnter = c.isHost ? c.canStart || c.status === "LIVE" : c.canJoin;
        const error = join.error ?? end.error ?? cancel.error ?? remove.error;
        return (
          <>
            {grant ? (
              <LiveRoom
                grant={grant}
                onLeave={() => {
                  setGrant(null);
                  if (!c.isHost) leave.mutate();
                }}
              />
            ) : null}
            <PageHeader
              title={c.title}
              subtitle={c.course.title}
              backHref={`/${user.segment}/live-classes`}
              action={
                c.isHost && c.status === "SCHEDULED" ? (
                  <ButtonLink to={`/${user.segment}/live-classes/${c.id}/edit`} variant="outline" size="sm">
                    <Pencil className="h-4 w-4" /> Edit
                  </ButtonLink>
                ) : undefined
              }
            />
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <div className="space-y-5 lg:col-span-2">
                <Card className="p-5 sm:p-6">
                  <div className="flex items-start gap-4">
                    <IconBox tone={c.course.color} size="lg">
                      <CourseIcon icon={c.course.icon} />
                    </IconBox>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-muted">{c.course.title}</p>
                      <h2 className="text-lg font-semibold text-ink">{c.title}</h2>
                      <div className="mt-2">
                        <ClassStatus c={c} />
                      </div>
                    </div>
                  </div>
                  {c.description ? <p className="mt-4 text-sm leading-relaxed text-ink-soft">{c.description}</p> : null}
                  <dl className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="flex items-center gap-3 rounded-xl bg-background p-3">
                      <CalendarDays className="h-5 w-5 text-primary" />
                      <div>
                        <dt className="text-xs text-muted">Date</dt>
                        <dd className="text-sm font-semibold text-ink">{formatDate(c.startTime, tz)}</dd>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 rounded-xl bg-background p-3">
                      <Clock className="h-5 w-5 text-primary" />
                      <div>
                        <dt className="text-xs text-muted">Time</dt>
                        <dd className="text-sm font-semibold text-ink">
                          {formatTime(c.startTime, tz)} – {formatTime(c.endTime, tz)}
                        </dd>
                      </div>
                    </div>
                  </dl>
                  {c.attendance ? (
                    <p className="mt-4 text-sm text-muted">
                      Your attendance: <span className={`font-semibold ${attendanceText[c.attendance].className}`}>{attendanceText[c.attendance].label}</span>
                    </p>
                  ) : null}
                  <FormMessage className="mt-4" state={error ? { ok: false, message: errorMessage(error) } : null} />
                  <div className="mt-5 flex flex-wrap gap-3">
                    {open ? (
                      canEnter ? (
                        <Button onClick={() => join.mutate()} disabled={join.isPending}>
                          {join.isPending ? <Spinner /> : c.isHost && c.status === "SCHEDULED" ? <Radio className="h-4 w-4" /> : <Video className="h-4 w-4" />}
                          {c.isHost ? (c.status === "LIVE" ? "Rejoin class" : "Start class") : "Join class"}
                        </Button>
                      ) : (
                        <span className={buttonClasses({ variant: "secondary", className: "cursor-default" })}>
                          <Video className="h-4 w-4" /> {c.isHost ? "Start" : "Join"} opens 15 min before start
                        </span>
                      )
                    ) : null}
                    {c.isHost && c.status === "LIVE" ? (
                      <Button variant="danger" disabled={end.isPending} onClick={() => window.confirm("End this class for everyone?") && end.mutate()}>
                        <Square className="h-4 w-4" /> End class
                      </Button>
                    ) : null}
                    {c.isHost && c.status === "SCHEDULED" ? (
                      <Button variant="outline" onClick={() => setCancelOpen(true)}>
                        <XCircle className="h-4 w-4" /> Cancel class
                      </Button>
                    ) : null}
                  </div>
                </Card>
                <Recordings c={c} />
              </div>
              <div className="space-y-5">
                <Card className="h-fit p-5">
                  <p className="text-xs font-medium text-muted">Instructor</p>
                  <div className="mt-3 flex items-center gap-3">
                    <Avatar name={c.teacher.fullName} src={c.teacher.avatarUrl} size={44} />
                    <div>
                      <p className="text-sm font-semibold text-ink">{c.teacherName || shortTeacherName(c.teacher.fullName)}</p>
                      <p className="text-xs text-muted">{c.course.title}</p>
                    </div>
                  </div>
                </Card>
                {c.isHost ? <Participants c={c} /> : null}
                {c.isHost && c.status === "SCHEDULED" && c.participantCount === 0 ? (
                  <Button variant="ghost" className="w-full text-danger" disabled={remove.isPending} onClick={() => window.confirm("Delete this class? This cannot be undone.") && remove.mutate()}>
                    Delete class
                  </Button>
                ) : null}
              </div>
            </div>
            <Modal open={cancelOpen} onClose={() => setCancelOpen(false)} title="Cancel this class?" description="Enrolled students will be notified that the class is cancelled.">
              <div className="flex justify-end gap-3">
                <Button variant="outline" onClick={() => setCancelOpen(false)}>
                  Keep class
                </Button>
                <Button variant="danger" disabled={cancel.isPending} onClick={() => cancel.mutate()}>
                  Cancel class
                </Button>
              </div>
            </Modal>
          </>
        );
      }}
    </QueryState>
  );
}

const classForm = z
  .object({
    courseId: z.string().min(1, "Choose a course"),
    title: z.string().trim().min(2, "Enter a title").max(160),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date"),
    start: z.string().regex(/^\d{2}:\d{2}$/, "Choose a start time"),
    end: z.string().regex(/^\d{2}:\d{2}$/, "Choose an end time"),
    description: z.string().max(2000),
    recordingEnabled: z.boolean(),
  })
  .refine((v) => v.end > v.start, { message: "End time must be after the start time", path: ["end"] });

function ClassForm({ existing }: { existing?: LiveClass }) {
  const { user } = useShell();
  const tz = user.timeZone;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const courses = useQuery({ queryKey: ["courses", "manageable"], queryFn: () => api.courses.list({ pageSize: 100 }), select: (p) => p.data.filter((c) => c.status !== "ARCHIVED") });
  const start = existing ? isoToLocalInput(existing.startTime, tz) : `${todayKey(tz)}T10:00`;
  const end = existing ? isoToLocalInput(existing.endTime, tz) : `${todayKey(tz)}T11:00`;
  const form = useApiForm(classForm, {
    defaultValues: {
      courseId: existing?.course.id ?? "",
      title: existing?.title ?? "",
      date: start.slice(0, 10),
      start: start.slice(11, 16),
      end: end.slice(11, 16),
      description: existing?.description ?? "",
      recordingEnabled: existing?.recordingEnabled ?? false,
    },
  });
  const onSubmit = form.submit(async (v) => {
    const body = {
      title: v.title,
      description: v.description.trim() || null,
      startTime: localInputToIso(`${v.date}T${v.start}`, tz),
      endTime: localInputToIso(`${v.date}T${v.end}`, tz),
      recordingEnabled: v.recordingEnabled,
    };
    const saved = existing ? await api.liveClasses.update(existing.id, body) : await api.liveClasses.create({ ...body, courseId: v.courseId });
    void qc.invalidateQueries({ queryKey: ["live-classes"] });
    void qc.invalidateQueries({ queryKey: ["calendar"] });
    navigate(`/${user.segment}/live-classes/${saved.id}`);
  });
  return (
    <Card className="max-w-2xl p-5 sm:p-6">
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <FormMessage state={form.status} />
        <Field label="Course" htmlFor="courseId" errors={err(form, "courseId")} hint={user.role === "ADMIN" ? "The course's primary teacher hosts the class." : undefined}>
          <Select id="courseId" disabled={Boolean(existing)} {...form.register("courseId")}>
            <option value="">Choose a course</option>
            {(courses.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Class title" htmlFor="title" errors={err(form, "title")}>
          <Input id="title" placeholder="e.g. Binary Search Trees" {...form.register("title")} />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Date" htmlFor="date" errors={err(form, "date")}>
            <Input id="date" type="date" {...form.register("date")} />
          </Field>
          <Field label="Start" htmlFor="start" errors={err(form, "start") ?? err(form, "startTime")}>
            <Input id="start" type="time" {...form.register("start")} />
          </Field>
          <Field label="End" htmlFor="end" errors={err(form, "end") ?? err(form, "endTime")}>
            <Input id="end" type="time" {...form.register("end")} />
          </Field>
        </div>
        <Field label="Description" htmlFor="description" errors={err(form, "description")}>
          <Textarea id="description" rows={4} placeholder="What will this class cover?" {...form.register("description")} />
        </Field>
        <Toggle label="Record this class" description="Recordings are saved to storage and can be published to students." {...form.register("recordingEnabled")} />
        <div className="flex flex-wrap gap-3">
          <SubmitButton pending={form.formState.isSubmitting} pendingLabel="Saving…">
            {existing ? "Save changes" : "Schedule class"}
          </SubmitButton>
          <ButtonLink to={existing ? `/${user.segment}/live-classes/${existing.id}` : `/${user.segment}/live-classes`} variant="outline">
            Cancel
          </ButtonLink>
        </div>
      </form>
    </Card>
  );
}

export function LiveClassNewPage() {
  const { user } = useShell();
  return (
    <>
      <PageHeader title="Schedule a class" backHref={`/${user.segment}/live-classes`} />
      <ClassForm />
    </>
  );
}

export function LiveClassEditPage() {
  const { classId = "" } = useParams();
  const { user } = useShell();
  const query = useQuery({ queryKey: ["live-classes", classId], queryFn: () => api.liveClasses.get(classId) });
  return (
    <>
      <PageHeader title="Edit class" backHref={`/${user.segment}/live-classes/${classId}`} />
      <QueryState query={query}>{(c) => <ClassForm existing={c} />}</QueryState>
    </>
  );
}
