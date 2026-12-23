import Link from "next/link";
import { ChevronDown, LifeBuoy, Mail, MessageSquareText } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { NotificationPreferences, PrivacyPreferences, Role } from "@/lib/types";
import { PasswordForm } from "./password-form";
import { PreferencesForm } from "./preferences-form";
import { ProfileForm } from "./profile-form";
import { TimezoneForm } from "./timezone-form";

const back = (role: Role) => `/${role}/settings`;

export async function SettingsProfilePage({ role }: { role: Role }) {
  const user = await requireRole(role);
  return (
    <>
      <PageHeader title="Edit Profile" subtitle="Update your name and photo" backHref={back(role)} />
      <Card className="max-w-2xl p-5 sm:p-6">
        <ProfileForm userId={user.id} fullName={user.profile.full_name} email={user.email} avatarUrl={user.profile.avatar_url} />
      </Card>
    </>
  );
}

export async function SettingsAccountPage({ role }: { role: Role }) {
  const user = await requireRole(role);
  return (
    <>
      <PageHeader title="Account & Security" subtitle="Password and regional settings" backHref={back(role)} />
      <div className="max-w-2xl space-y-5">
        <Card className="p-5 sm:p-6">
          <h2 className="mb-4 text-base font-semibold text-ink">Change password</h2>
          <PasswordForm />
        </Card>
        <Card className="p-5 sm:p-6">
          <h2 className="mb-4 text-base font-semibold text-ink">Timezone</h2>
          <TimezoneForm current={user.timeZone} />
        </Card>
      </div>
    </>
  );
}

const notificationItems: { name: keyof NotificationPreferences; label: string; description: string; roles?: Role[] }[] = [
  { name: "announcements", label: "Announcements", description: "Course and platform announcements" },
  { name: "assignments", label: "Assignments", description: "New assignments, submissions and deadlines" },
  { name: "grades", label: "Grades", description: "When grades and feedback are published", roles: ["student"] },
  { name: "live_classes", label: "Live classes", description: "Classes scheduled, starting or changed" },
  { name: "messages", label: "Messages", description: "New direct messages" },
  { name: "achievements", label: "Achievements", description: "Badges and milestones you unlock", roles: ["student"] },
  { name: "email_digest", label: "Weekly email digest", description: "A summary of your week by email" },
];

export async function SettingsNotificationsPage({ role }: { role: Role }) {
  const user = await requireRole(role);
  const prefs = (user.settings?.notification_preferences ?? {}) as Partial<NotificationPreferences>;
  return (
    <>
      <PageHeader title="Notifications" subtitle="Choose which notifications you receive" backHref={back(role)} />
      <Card className="max-w-2xl p-5 sm:p-6">
        <PreferencesForm
          kind="notifications"
          items={notificationItems
            .filter((i) => !i.roles || i.roles.includes(role))
            .map((i) => ({ name: i.name, label: i.label, description: i.description, checked: prefs[i.name] ?? true }))}
        />
      </Card>
    </>
  );
}

const privacyItems: { name: keyof PrivacyPreferences; label: string; description: string; roles?: Role[] }[] = [
  { name: "show_profile_to_classmates", label: "Show my profile", description: "Let other members of your courses see your name and photo" },
  { name: "show_online_status", label: "Show online status", description: "Let people you message see when you're active" },
  {
    name: "share_progress_with_teachers",
    label: "Share detailed progress with teachers",
    description: "Teachers can always see grades and attendance for their courses; this shares lesson-level activity too",
    roles: ["student"],
  },
];

export async function SettingsPrivacyPage({ role }: { role: Role }) {
  const user = await requireRole(role);
  const prefs = (user.settings?.privacy_preferences ?? {}) as Partial<PrivacyPreferences>;
  return (
    <>
      <PageHeader title="Privacy" subtitle="Control what others can see" backHref={back(role)} />
      <div className="max-w-2xl space-y-5">
        <Card className="p-5 sm:p-6">
          <PreferencesForm
            kind="privacy"
            items={privacyItems
              .filter((i) => !i.roles || i.roles.includes(role))
              .map((i) => ({ name: i.name, label: i.label, description: i.description, checked: prefs[i.name] ?? true }))}
          />
        </Card>
        <Card className="p-5 text-sm leading-relaxed text-muted sm:p-6">
          Your private records — grades, submissions, attendance and study plans — are only visible to you, the teachers of your
          courses and administrators. Other students can never see them.
        </Card>
      </div>
    </>
  );
}

const faqs: Record<Role | "all", { q: string; a: string }[]> = {
  all: [
    { q: "How do I reset my password?", a: "Go to Account & Security and change it, or use “Forgot password” on the sign-in page to get a reset link by email." },
    { q: "Why are times shown in a different timezone?", a: "Dates use the timezone in Account & Security. Change it there to match where you are." },
    { q: "Who can I message?", a: "Students can message their teachers and administrators; teachers can message their students, other teachers and administrators." },
  ],
  student: [
    { q: "How is my progress calculated?", a: "Each course shows the share of its lessons you have completed. Overall progress combines all your active courses." },
    { q: "How is my GPA calculated?", a: "Each graded assignment counts towards a course average on a 10-point scale; your GPA is the average across your courses." },
    { q: "How do I join a live class?", a: "Open Live Classes or your dashboard schedule and press Join when the class is live. Your attendance is recorded by your teacher." },
    { q: "How do I earn achievements?", a: "Badges unlock automatically as you complete lessons, submit assignments early, attend classes, keep a streak and finish goals." },
  ],
  teacher: [
    { q: "How do I start a live class?", a: "Open the class in Live Classes and press Start. A meeting link is created automatically if you haven't added one." },
    { q: "How do I grade a submission?", a: "Open the assignment, choose a submission and enter marks and feedback. Students are notified straight away." },
    { q: "Can I add resources to any course?", a: "You can add resources, lessons and assignments to the courses assigned to you. Ask an administrator to assign new courses." },
  ],
  admin: [
    { q: "How do I add a new user?", a: "Use Students or Teachers to create an account. The user receives a password you set and can change it after signing in." },
    { q: "What happens when I deactivate a user?", a: "They are signed out and cannot sign in until reactivated. Their records are kept." },
    { q: "Where can I change institution details?", a: "Open Settings → Platform Settings to update the institution name, academic term and messaging rules." },
  ],
};

export async function SettingsHelpPage({ role }: { role: Role }) {
  await requireRole(role);
  const supabase = await createClient();
  const { data: app } = await supabase.from("app_settings").select("institution_name, support_email").maybeSingle();
  const { data: admin } = await supabase.from("profiles").select("id").eq("role", "admin").eq("status", "active").limit(1).maybeSingle();
  const items = [...faqs[role], ...faqs.all];
  return (
    <>
      <PageHeader title="Help & Support" subtitle="Answers to common questions" backHref={back(role)} />
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          {items.map((item) => (
            <details key={item.q} className="group rounded-2xl border border-line/70 bg-card p-4 shadow-card [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-ink">
                {item.q}
                <ChevronDown className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180" />
              </summary>
              <p className="mt-2.5 text-sm leading-relaxed text-muted">{item.a}</p>
            </details>
          ))}
        </div>
        <Card className="h-fit p-5">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary-light text-primary">
            <LifeBuoy className="h-5 w-5" />
          </span>
          <h2 className="mt-3 text-base font-semibold text-ink">Still need help?</h2>
          <p className="mt-1 text-sm text-muted">The {app?.institution_name ?? "Learnova"} support team is happy to help.</p>
          <div className="mt-4 space-y-2">
            {admin && role !== "admin" ? (
              <Link href={`/${role}/messages/${admin.id}`} className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary-600">
                <MessageSquareText className="h-4 w-4" /> Message an administrator
              </Link>
            ) : null}
            {app?.support_email ? (
              <a href={`mailto:${app.support_email}`} className="flex items-center gap-2 rounded-xl border border-line px-4 py-2.5 text-sm font-semibold text-ink hover:bg-primary-50">
                <Mail className="h-4 w-4" /> {app.support_email}
              </a>
            ) : null}
          </div>
        </Card>
      </div>
    </>
  );
}
