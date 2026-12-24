import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { Bell, ChevronRight, CircleHelp, KeyRound, LogOut, Mail, Monitor, ScrollText, Settings2, ShieldCheck, Smartphone, Trophy, UserRound, type LucideIcon } from "lucide-react";
import { NOTIFICATION_TYPES, type NotificationType } from "@learnova/constants";
import { profileUpdateSchema } from "@learnova/validation";
import { PageHeader } from "@/components/layout/page-header";
import { useShell } from "@/components/layout/shell-context";
import { SettingsMenu } from "@/components/settings/settings-menu";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Field, Input, Select, Textarea, Toggle } from "@/components/ui/form";
import { FormMessage } from "@/components/ui/form-message";
import { QueryState } from "@/components/ui/query-state";
import { Spinner } from "@/components/ui/spinner";
import { SubmitButton } from "@/components/ui/submit-button";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth-store";
import { relativeTime } from "@/lib/dates";
import { err, useApiForm } from "@/lib/forms";
import type { ActionState, RoleSegment } from "@/lib/types";
import { humanize, roleLabel } from "@/lib/utils";
import { ChangePasswordForm } from "../auth/auth-pages";

interface Section {
  key: string;
  label: string;
  description: string;
  href: string;
  icon: LucideIcon;
  tone: string;
}

function sections(segment: RoleSegment): Section[] {
  const base = `/${segment}/settings`;
  const list: Section[] = [
    { key: "profile", label: "Edit Profile", description: "Name, phone and profile photo", href: `${base}/profile`, icon: UserRound, tone: "bg-primary-light text-primary" },
    { key: "account", label: "Account & Security", description: "Password, timezone and devices", href: `${base}/account`, icon: KeyRound, tone: "bg-info-light text-info" },
    { key: "notifications", label: "Notifications", description: "Choose what you hear about", href: `${base}/notifications`, icon: Bell, tone: "bg-warning-light text-warning-600" },
    { key: "privacy", label: "Privacy", description: "Control what others can see", href: `${base}/privacy`, icon: ShieldCheck, tone: "bg-success-light text-success-600" },
  ];
  if (segment === "student") list.push({ key: "achievements", label: "Achievements", description: "Badges you have earned", href: "/student/achievements", icon: Trophy, tone: "bg-warning-light text-warning-600" });
  if (segment === "admin") {
    list.push({ key: "platform", label: "Platform Settings", description: "Institution, grading, attendance and security", href: `${base}/platform`, icon: Settings2, tone: "bg-primary-light text-primary" });
    list.push({ key: "audit", label: "Audit Log", description: "Sign-ins, account changes and exports", href: `${base}/audit-log`, icon: ScrollText, tone: "bg-info-light text-info" });
  }
  list.push({ key: "help", label: "Help & Support", description: "FAQs and contact support", href: `${base}/help`, icon: CircleHelp, tone: "bg-danger-light text-danger" });
  return list;
}

function useLogout() {
  const signOut = useAuth((s) => s.signOut);
  const navigate = useNavigate();
  return async () => {
    await signOut();
    navigate("/login?notice=signed-out", { replace: true });
  };
}

export function SettingsOverviewPage() {
  const { user } = useShell();
  const logout = useLogout();
  const list = sections(user.segment);
  const dashboard = useQuery({ queryKey: ["dashboard", "student"], queryFn: api.dashboard.student, enabled: user.role === "STUDENT" });
  const stats =
    user.role === "STUDENT" && dashboard.data
      ? [
          { label: "Courses", value: dashboard.data.courses.length },
          { label: "GPA", value: dashboard.data.stats.gpa?.toFixed(1) ?? "—" },
          { label: "Streak", value: `${dashboard.data.stats.currentStreak}d` },
        ]
      : null;

  return (
    <>
      <PageHeader title="Profile" subtitle="Manage your profile and preferences" backHref={`/${user.segment}/dashboard`} mobileAction={<SettingsMenu items={list.map((s) => ({ label: s.label, href: s.href }))} />} />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card className="h-fit p-6 text-center">
          <Avatar name={user.name} src={user.avatarUrl} size={96} ring className="mx-auto" />
          <h2 className="mt-4 text-lg font-bold text-ink">{user.name}</h2>
          <p className="mt-0.5 text-sm font-medium text-primary">{roleLabel(user.role)}</p>
          <p className="mt-2 flex items-center justify-center gap-1.5 text-xs text-muted">
            <Mail className="h-3.5 w-3.5" /> {user.email}
          </p>
          {stats ? (
            <div className="mt-5 grid grid-cols-3 divide-x divide-line rounded-2xl bg-background py-3">
              {stats.map((s) => (
                <div key={s.label}>
                  <p className="text-lg font-bold text-ink">{s.value}</p>
                  <p className="text-[11px] font-medium text-muted">{s.label}</p>
                </div>
              ))}
            </div>
          ) : null}
          <Link to={`/${user.segment}/settings/profile`} className="mt-5 inline-flex h-10 items-center justify-center rounded-xl bg-primary-light px-5 text-[13px] font-semibold text-primary hover:bg-[#e6e2ff]">
            Edit Profile
          </Link>
        </Card>
        <div className="lg:col-span-2">
          <Card className="divide-y divide-line/70 p-2">
            {list.map(({ key, label, description, href, icon: Icon, tone }) => (
              <Link key={key} to={href} className="flex items-center gap-3.5 rounded-xl p-3 hover:bg-primary-50/60">
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tone}`}>
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-ink">{label}</span>
                  <span className="block truncate text-xs text-muted">{description}</span>
                </span>
                <ChevronRight className="h-4 w-4 text-muted" />
              </Link>
            ))}
            <button type="button" onClick={() => void logout()} className="flex w-full items-center gap-3.5 rounded-xl p-3 text-left hover:bg-danger-light/60">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-danger-light text-danger">
                <LogOut className="h-[18px] w-[18px]" />
              </span>
              <span className="text-sm font-semibold text-danger">Logout</span>
            </button>
          </Card>
        </div>
      </div>
    </>
  );
}

function SettingsShell({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  const { user } = useShell();
  return (
    <>
      <PageHeader title={title} subtitle={subtitle} backHref={`/${user.segment}/settings`} />
      <div className="max-w-2xl space-y-5">{children}</div>
    </>
  );
}

const profileForm = profileUpdateSchema.required({ firstName: true, lastName: true }).extend({ phone: z.string().trim().max(32), biography: z.string().max(2000) });

export function ProfileSettingsPage() {
  const { user } = useShell();
  const setUser = useAuth((s) => s.setUser);
  const qc = useQueryClient();
  const me = user.me;
  const form = useApiForm(profileForm, { defaultValues: { firstName: me.firstName, lastName: me.lastName, phone: me.phone ?? "", biography: me.teacherProfile?.biography ?? "" } });
  const [avatarStatus, setAvatarStatus] = useState<ActionState | null>(null);
  const [uploading, setUploading] = useState(false);

  const onSubmit = form.submit(async (v) => {
    const body: Record<string, unknown> = { firstName: v.firstName, lastName: v.lastName, phone: v.phone || null };
    if (user.role === "TEACHER") body.biography = v.biography.trim() || null;
    setUser(await api.profile.update(body));
    void qc.invalidateQueries();
    return "Your profile has been updated.";
  });

  const uploadAvatar = async (file: File) => {
    setAvatarStatus(null);
    setUploading(true);
    try {
      const saved = await api.files.upload(file, "AVATAR");
      setUser(await api.profile.setAvatar(saved.id));
      setAvatarStatus({ ok: true, message: "Profile photo updated." });
    } catch (e) {
      setAvatarStatus({ ok: false, message: errorMessage(e) });
    } finally {
      setUploading(false);
    }
  };
  const removeAvatar = useMutation({ mutationFn: api.profile.removeAvatar, onSuccess: async () => setUser(await api.auth.me()) });

  return (
    <SettingsShell title="Edit Profile" subtitle="Your name and photo are visible to your classes">
      <Card className="p-5 sm:p-6">
        <CardHeader title="Profile photo" />
        <div className="mt-4 flex flex-wrap items-center gap-4">
          <Avatar name={user.name} src={user.avatarUrl} size={72} ring />
          <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl bg-primary-light px-4 text-[13px] font-semibold text-primary hover:bg-[#e6e2ff]">
            {uploading ? <Spinner /> : null} {uploading ? "Uploading…" : "Upload photo"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              disabled={uploading}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void uploadAvatar(file);
                e.target.value = "";
              }}
            />
          </label>
          {user.avatarUrl ? (
            <Button variant="ghost" size="sm" onClick={() => removeAvatar.mutate()} disabled={removeAvatar.isPending}>
              Remove
            </Button>
          ) : null}
        </div>
        <FormMessage className="mt-4" state={avatarStatus} />
      </Card>
      <Card className="p-5 sm:p-6">
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <FormMessage state={form.status} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="First name" htmlFor="firstName" errors={err(form, "firstName")}>
              <Input id="firstName" autoComplete="given-name" {...form.register("firstName")} />
            </Field>
            <Field label="Last name" htmlFor="lastName" errors={err(form, "lastName")}>
              <Input id="lastName" autoComplete="family-name" {...form.register("lastName")} />
            </Field>
          </div>
          <Field label="Email" htmlFor="email" hint="Contact an administrator to change your email address.">
            <Input id="email" value={user.email} disabled readOnly />
          </Field>
          <Field label="Phone" htmlFor="phone" errors={err(form, "phone")}>
            <Input id="phone" type="tel" autoComplete="tel" {...form.register("phone")} />
          </Field>
          {user.role === "TEACHER" ? (
            <Field label="Biography" htmlFor="biography" errors={err(form, "biography")}>
              <Textarea id="biography" rows={4} {...form.register("biography")} />
            </Field>
          ) : null}
          <SubmitButton pending={form.formState.isSubmitting} pendingLabel="Saving…">
            Save changes
          </SubmitButton>
        </form>
      </Card>
    </SettingsShell>
  );
}

type UserSettings = {
  timezone: string;
  locale: string;
  profileVisibility: "PUBLIC" | "COURSE" | "PRIVATE";
  showEmail: boolean;
  showOnlineStatus: boolean;
  studyReminders: boolean;
  weeklyDigest: boolean;
  notificationPreferences: { type: NotificationType; inApp: boolean; email: boolean; push: boolean }[];
};

function useUserSettings() {
  return useQuery({ queryKey: ["settings", "me"], queryFn: () => api.settings.get() as Promise<unknown> as Promise<UserSettings> });
}

function useSaveSettings() {
  const qc = useQueryClient();
  const bootstrap = useAuth((s) => s.bootstrap);
  return useMutation({
    mutationFn: (body: Partial<UserSettings>) => api.settings.update(body),
    onSuccess: async (_d, body) => {
      await qc.invalidateQueries({ queryKey: ["settings"] });
      if (body.timezone) {
        await bootstrap();
        void qc.invalidateQueries();
      }
    },
  });
}

const timezones = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : ["UTC"];

export function AccountSettingsPage() {
  const settings = useUserSettings();
  const save = useSaveSettings();
  const qc = useQueryClient();
  const logout = useLogout();
  const sessions = useQuery({ queryKey: ["auth", "sessions"], queryFn: api.auth.sessions });
  const revoke = useMutation({ mutationFn: api.auth.revokeSession, onSuccess: () => qc.invalidateQueries({ queryKey: ["auth", "sessions"] }) });
  const logoutAll = useMutation({ mutationFn: api.auth.logoutAll, onSuccess: () => void logout() });

  return (
    <SettingsShell title="Account & Security" subtitle="Password, timezone and signed-in devices">
      <Card className="p-5 sm:p-6">
        <CardHeader title="Change password" />
        <div className="mt-4">
          <ChangePasswordForm onDone={() => void qc.invalidateQueries({ queryKey: ["auth", "sessions"] })} />
        </div>
      </Card>
      <Card className="p-5 sm:p-6">
        <CardHeader title="Timezone & language" />
        <QueryState query={settings}>
          {(s) => (
            <form
              className="mt-4 space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                save.mutate({ timezone: String(data.get("timezone")), locale: String(data.get("locale")) });
              }}
            >
              <FormMessage state={save.isError ? { ok: false, message: errorMessage(save.error) } : save.isSuccess ? { ok: true, message: "Saved." } : null} />
              <Field label="Timezone" htmlFor="timezone" hint="Class times, deadlines and your study streak use this timezone.">
                <Select id="timezone" name="timezone" defaultValue={s.timezone}>
                  {timezones.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz.replace(/_/g, " ")}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Language & region" htmlFor="locale">
                <Select id="locale" name="locale" defaultValue={s.locale}>
                  {["en-IN", "en-GB", "en-US"].map((l) => (
                    <option key={l} value={l}>
                      {new Intl.DisplayNames([l], { type: "language" }).of(l) ?? l}
                    </option>
                  ))}
                </Select>
              </Field>
              <SubmitButton pending={save.isPending}>Save</SubmitButton>
            </form>
          )}
        </QueryState>
      </Card>
      <Card className="p-5 sm:p-6">
        <CardHeader title="Signed-in devices" action={<Button variant="ghost" size="sm" className="text-danger" disabled={logoutAll.isPending} onClick={() => window.confirm("Sign out of every device, including this one?") && logoutAll.mutate()}>Sign out everywhere</Button>} />
        <QueryState query={sessions}>
          {(rows) => (
            <ul className="mt-3 divide-y divide-line">
              {rows.map((s) => {
                const Icon = s.platform === "WEB" ? Monitor : Smartphone;
                return (
                  <li key={s.id} className="flex items-center gap-3 py-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-light text-primary">
                      <Icon className="h-[18px] w-[18px]" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink">
                        {s.deviceName || humanize(s.platform)} {s.current ? <span className="text-xs font-medium text-success-600">· This device</span> : null}
                      </p>
                      <p className="text-xs text-muted">Active {relativeTime(s.lastSeenAt)}</p>
                    </div>
                    {!s.current ? (
                      <Button variant="outline" size="sm" disabled={revoke.isPending} onClick={() => revoke.mutate(s.id)}>
                        Sign out
                      </Button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </QueryState>
      </Card>
    </SettingsShell>
  );
}

export function NotificationSettingsPage() {
  const settings = useUserSettings();
  const save = useSaveSettings();
  return (
    <SettingsShell title="Notifications" subtitle="Choose how you hear about each kind of update">
      <QueryState query={settings}>
        {(s) => {
          const prefs = new Map(s.notificationPreferences.map((p) => [p.type, p]));
          const rows = NOTIFICATION_TYPES.map((type) => prefs.get(type) ?? { type, inApp: true, email: false, push: true });
          return (
            <form
              className="space-y-5"
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                save.mutate({
                  studyReminders: data.has("studyReminders"),
                  weeklyDigest: data.has("weeklyDigest"),
                  notificationPreferences: NOTIFICATION_TYPES.map((type) => ({ type, inApp: data.has(`${type}.inApp`), email: data.has(`${type}.email`), push: data.has(`${type}.push`) })),
                });
              }}
            >
              <FormMessage state={save.isError ? { ok: false, message: errorMessage(save.error) } : save.isSuccess ? { ok: true, message: "Notification preferences saved." } : null} />
              <Card className="divide-y divide-line px-5">
                <Toggle name="studyReminders" defaultChecked={s.studyReminders} label="Study reminders" description="Reminders before planned study sessions" />
                <Toggle name="weeklyDigest" defaultChecked={s.weeklyDigest} label="Weekly digest" description="A weekly email summary of your progress" />
              </Card>
              <Card className="overflow-x-auto p-0">
                <table className="w-full min-w-[420px] text-sm">
                  <thead>
                    <tr className="border-b border-line text-left text-xs text-muted">
                      <th className="px-5 py-3 font-medium">Notification</th>
                      <th className="px-3 py-3 text-center font-medium">In app</th>
                      <th className="px-3 py-3 text-center font-medium">Email</th>
                      <th className="px-3 py-3 text-center font-medium">Push</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((p) => (
                      <tr key={p.type} className="border-b border-line/70 last:border-0">
                        <td className="px-5 py-3 font-medium text-ink">{humanize(p.type)}</td>
                        {(["inApp", "email", "push"] as const).map((channel) => (
                          <td key={channel} className="px-3 py-3 text-center">
                            <input type="checkbox" name={`${p.type}.${channel}`} defaultChecked={p[channel]} aria-label={`${humanize(p.type)} ${channel}`} className="h-4 w-4 accent-[#6C5CE7]" />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
              <SubmitButton pending={save.isPending}>Save preferences</SubmitButton>
            </form>
          );
        }}
      </QueryState>
    </SettingsShell>
  );
}

export function PrivacySettingsPage() {
  const settings = useUserSettings();
  const save = useSaveSettings();
  return (
    <SettingsShell title="Privacy" subtitle="Control what other people can see">
      <QueryState query={settings}>
        {(s) => (
          <form
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              save.mutate({ profileVisibility: data.get("profileVisibility") as UserSettings["profileVisibility"], showEmail: data.has("showEmail"), showOnlineStatus: data.has("showOnlineStatus") });
            }}
          >
            <FormMessage state={save.isError ? { ok: false, message: errorMessage(save.error) } : save.isSuccess ? { ok: true, message: "Privacy settings saved." } : null} />
            <Card className="p-5">
              <Field label="Who can see your profile" htmlFor="profileVisibility">
                <Select id="profileVisibility" name="profileVisibility" defaultValue={s.profileVisibility}>
                  <option value="PUBLIC">Everyone at the institution</option>
                  <option value="COURSE">People in my courses</option>
                  <option value="PRIVATE">Only my teachers and administrators</option>
                </Select>
              </Field>
            </Card>
            <Card className="divide-y divide-line px-5">
              <Toggle name="showEmail" defaultChecked={s.showEmail} label="Show my email address" description="Let classmates see your email on your profile" />
              <Toggle name="showOnlineStatus" defaultChecked={s.showOnlineStatus} label="Show when I'm online" description="Shown in messages" />
            </Card>
            <SubmitButton pending={save.isPending}>Save</SubmitButton>
          </form>
        )}
      </QueryState>
    </SettingsShell>
  );
}

const faqs = [
  { q: "How do I join a live class?", a: "Open Live Classes and choose the class. The Join button becomes available 15 minutes before it starts." },
  { q: "Why can't I submit an assignment?", a: "Submissions close at the due date unless your teacher allows late work. Check the assignment page for details." },
  { q: "How is my GPA calculated?", a: "Each course's published grades are averaged and converted to grade points on a 10-point scale, then weighted by course credits." },
  { q: "How does the study streak work?", a: "Completing a lesson, a study session or attending a class counts as activity for the day in your timezone." },
  { q: "I forgot my password.", a: "Use “Forgot password?” on the sign-in screen. We will email you a reset link and a 6-digit code." },
];

export function HelpPage() {
  const info = useQuery({ queryKey: ["settings", "public"], queryFn: api.settings.public });
  const institution = (info.data?.institution ?? {}) as { name?: string; supportEmail?: string; phone?: string };
  return (
    <SettingsShell title="Help & Support" subtitle="Answers to common questions">
      <Card className="divide-y divide-line px-5">
        {faqs.map((f) => (
          <details key={f.q} className="group py-4">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-ink">
              {f.q}
              <ChevronRight className="h-4 w-4 text-muted transition-transform group-open:rotate-90" />
            </summary>
            <p className="mt-2 text-sm leading-relaxed text-muted">{f.a}</p>
          </details>
        ))}
      </Card>
      <Card className="p-5">
        <CardHeader title="Contact support" />
        <p className="mt-2 text-sm text-muted">{institution.name ?? "Your institution"} support team</p>
        {institution.supportEmail ? (
          <a href={`mailto:${institution.supportEmail}`} className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline">
            <Mail className="h-4 w-4" /> {institution.supportEmail}
          </a>
        ) : null}
        {institution.phone ? <p className="mt-1 text-sm text-ink-soft">{institution.phone}</p> : null}
      </Card>
    </SettingsShell>
  );
}

type SystemSettings = {
  institution: { name: string; shortName: string | null; supportEmail: string; website: string | null; address: string | null; phone: string | null };
  academic: { currentTermName: string; defaultTimezone: string; weekStartsOn: number; allowStudentMessaging: boolean };
  grading: { scale: { letter: string; minPoints: number; label: string }[]; passPoints: number };
  attendance: { lateCountsAsPresent: boolean; excludeExcused: boolean; minimumPercentage: number };
  notifications: { emailEnabled: boolean; pushEnabled: boolean; deadlineReminderHours: number; classReminderMinutes: number };
  security: { sessionDays: number; maxFailedLogins: number; lockMinutes: number };
};

function SaveGroup({ group, children, onSubmit }: { group: string; children: React.ReactNode; onSubmit: (data: FormData) => object }) {
  const qc = useQueryClient();
  const save = useMutation({ mutationFn: (body: object) => api.settings.updateSystem(body), onSuccess: () => qc.invalidateQueries({ queryKey: ["settings"] }) });
  return (
    <Card className="p-5 sm:p-6">
      <CardHeader title={group} />
      <form
        className="mt-4 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(onSubmit(new FormData(e.currentTarget)));
        }}
      >
        <FormMessage state={save.isError ? { ok: false, message: errorMessage(save.error) } : save.isSuccess ? { ok: true, message: `${group} saved.` } : null} />
        {children}
        <SubmitButton pending={save.isPending}>Save {group.toLowerCase()}</SubmitButton>
      </form>
    </Card>
  );
}

const text = (d: FormData, k: string) => String(d.get(k) ?? "").trim();
const num = (d: FormData, k: string) => Number(d.get(k));
const nullable = (d: FormData, k: string) => text(d, k) || null;

export function PlatformSettingsPage() {
  const system = useQuery({ queryKey: ["settings", "system"], queryFn: () => api.settings.system() as Promise<unknown> as Promise<SystemSettings> });
  return (
    <SettingsShell title="Platform Settings" subtitle="Applies to everyone at the institution">
      <QueryState query={system}>
        {(s) => (
          <>
            <SaveGroup group="Institution" onSubmit={(d) => ({ institution: { name: text(d, "name"), shortName: nullable(d, "shortName"), supportEmail: text(d, "supportEmail"), website: nullable(d, "website"), address: nullable(d, "address"), phone: nullable(d, "phone") } })}>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Name" htmlFor="name"><Input id="name" name="name" defaultValue={s.institution.name} required /></Field>
                <Field label="Short name" htmlFor="shortName"><Input id="shortName" name="shortName" defaultValue={s.institution.shortName ?? ""} /></Field>
                <Field label="Support email" htmlFor="supportEmail"><Input id="supportEmail" name="supportEmail" type="email" defaultValue={s.institution.supportEmail} required /></Field>
                <Field label="Phone" htmlFor="instPhone"><Input id="instPhone" name="phone" defaultValue={s.institution.phone ?? ""} /></Field>
              </div>
              <Field label="Website" htmlFor="website"><Input id="website" name="website" type="url" defaultValue={s.institution.website ?? ""} /></Field>
              <Field label="Address" htmlFor="address"><Textarea id="address" name="address" rows={2} defaultValue={s.institution.address ?? ""} /></Field>
            </SaveGroup>
            <SaveGroup group="Academic" onSubmit={(d) => ({ academic: { currentTermName: text(d, "currentTermName"), defaultTimezone: text(d, "defaultTimezone"), weekStartsOn: num(d, "weekStartsOn"), allowStudentMessaging: d.has("allowStudentMessaging") } })}>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Current term" htmlFor="currentTermName"><Input id="currentTermName" name="currentTermName" defaultValue={s.academic.currentTermName} required /></Field>
                <Field label="Week starts on" htmlFor="weekStartsOn">
                  <Select id="weekStartsOn" name="weekStartsOn" defaultValue={s.academic.weekStartsOn}>
                    {["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((d, i) => <option key={d} value={i}>{d}</option>)}
                  </Select>
                </Field>
              </div>
              <Field label="Default timezone" htmlFor="defaultTimezone">
                <Select id="defaultTimezone" name="defaultTimezone" defaultValue={s.academic.defaultTimezone}>
                  {timezones.map((tz) => <option key={tz} value={tz}>{tz.replace(/_/g, " ")}</option>)}
                </Select>
              </Field>
              <Toggle name="allowStudentMessaging" defaultChecked={s.academic.allowStudentMessaging} label="Students can message each other" description="Teachers and administrators can always be messaged" />
            </SaveGroup>
            <SaveGroup
              group="Grading"
              onSubmit={(d) => ({ grading: { passPoints: num(d, "passPoints"), scale: s.grading.scale.map((band, i) => ({ letter: text(d, `letter${i}`), minPoints: num(d, `min${i}`), label: text(d, `label${i}`) })) } })}
            >
              <div className="overflow-x-auto">
                <table className="w-full min-w-[360px] text-sm">
                  <thead>
                    <tr className="text-left text-xs text-muted"><th className="pb-2 font-medium">Letter</th><th className="pb-2 font-medium">Minimum points</th><th className="pb-2 font-medium">Label</th></tr>
                  </thead>
                  <tbody>
                    {s.grading.scale.map((band, i) => (
                      <tr key={i}>
                        <td className="py-1 pr-2"><Input name={`letter${i}`} defaultValue={band.letter} className="h-9" aria-label="Letter" /></td>
                        <td className="py-1 pr-2"><Input name={`min${i}`} type="number" min={0} max={10} step="0.1" defaultValue={band.minPoints} className="h-9" aria-label="Minimum points" /></td>
                        <td className="py-1"><Input name={`label${i}`} defaultValue={band.label} className="h-9" aria-label="Label" /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Field label="Pass mark (grade points)" htmlFor="passPoints" className="w-48"><Input id="passPoints" name="passPoints" type="number" min={0} max={10} step="0.1" defaultValue={s.grading.passPoints} /></Field>
            </SaveGroup>
            <SaveGroup group="Attendance" onSubmit={(d) => ({ attendance: { lateCountsAsPresent: d.has("lateCountsAsPresent"), excludeExcused: d.has("excludeExcused"), minimumPercentage: num(d, "minimumPercentage") } })}>
              <Toggle name="lateCountsAsPresent" defaultChecked={s.attendance.lateCountsAsPresent} label="Late counts as attended" />
              <Toggle name="excludeExcused" defaultChecked={s.attendance.excludeExcused} label="Exclude excused absences from the rate" />
              <Field label="Minimum attendance (%)" htmlFor="minimumPercentage" className="w-48"><Input id="minimumPercentage" name="minimumPercentage" type="number" min={0} max={100} defaultValue={s.attendance.minimumPercentage} /></Field>
            </SaveGroup>
            <SaveGroup group="Notifications" onSubmit={(d) => ({ notifications: { emailEnabled: d.has("emailEnabled"), pushEnabled: d.has("pushEnabled"), deadlineReminderHours: num(d, "deadlineReminderHours"), classReminderMinutes: num(d, "classReminderMinutes") } })}>
              <Toggle name="emailEnabled" defaultChecked={s.notifications.emailEnabled} label="Send email notifications" />
              <Toggle name="pushEnabled" defaultChecked={s.notifications.pushEnabled} label="Send push notifications" />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Deadline reminder (hours before)" htmlFor="deadlineReminderHours"><Input id="deadlineReminderHours" name="deadlineReminderHours" type="number" min={1} max={168} defaultValue={s.notifications.deadlineReminderHours} /></Field>
                <Field label="Class reminder (minutes before)" htmlFor="classReminderMinutes"><Input id="classReminderMinutes" name="classReminderMinutes" type="number" min={5} max={1440} defaultValue={s.notifications.classReminderMinutes} /></Field>
              </div>
            </SaveGroup>
            <SaveGroup group="Security" onSubmit={(d) => ({ security: { sessionDays: num(d, "sessionDays"), maxFailedLogins: num(d, "maxFailedLogins"), lockMinutes: num(d, "lockMinutes") } })}>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Field label="Session length (days)" htmlFor="sessionDays"><Input id="sessionDays" name="sessionDays" type="number" min={1} max={90} defaultValue={s.security.sessionDays} /></Field>
                <Field label="Failed sign-ins before lock" htmlFor="maxFailedLogins"><Input id="maxFailedLogins" name="maxFailedLogins" type="number" min={3} max={20} defaultValue={s.security.maxFailedLogins} /></Field>
                <Field label="Lock duration (minutes)" htmlFor="lockMinutes"><Input id="lockMinutes" name="lockMinutes" type="number" min={1} max={1440} defaultValue={s.security.lockMinutes} /></Field>
              </div>
            </SaveGroup>
          </>
        )}
      </QueryState>
    </SettingsShell>
  );
}
