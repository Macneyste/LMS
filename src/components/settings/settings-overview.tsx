import Link from "next/link";
import { ChevronRight, LogOut, Mail } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Avatar } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import type { SessionUser } from "@/lib/auth";
import { roleLabel } from "@/lib/utils";
import { settingsSections } from "./sections";
import { SettingsMenu } from "./settings-menu";

/** Profile screen (phones) / settings home (desktop) for every role. */
export function SettingsOverview({ user, stats }: { user: SessionUser; stats?: { label: string; value: string | number }[] }) {
  const role = user.profile.role;
  const sections = settingsSections(role);
  return (
    <>
      <PageHeader
        title="Profile"
        subtitle="Manage your profile and preferences"
        backHref={`/${role}/dashboard`}
        mobileAction={<SettingsMenu items={sections.map((s) => ({ label: s.label, href: s.href }))} />}
      />
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="h-fit p-6 text-center">
          <Avatar name={user.profile.full_name} src={user.profile.avatar_url} size={96} ring className="mx-auto" />
          <h2 className="mt-4 text-lg font-bold text-ink">{user.profile.full_name}</h2>
          <p className="mt-0.5 text-sm font-medium text-primary">{roleLabel(role)}</p>
          <p className="mt-2 flex items-center justify-center gap-1.5 text-xs text-muted">
            <Mail className="h-3.5 w-3.5" /> {user.email}
          </p>
          {stats?.length ? (
            <div className="mt-5 grid grid-cols-3 divide-x divide-line rounded-2xl bg-background py-3">
              {stats.map((s) => (
                <div key={s.label}>
                  <p className="text-lg font-bold text-ink">{s.value}</p>
                  <p className="text-[11px] font-medium text-muted">{s.label}</p>
                </div>
              ))}
            </div>
          ) : null}
          <Link
            href={`/${role}/settings/profile`}
            className="mt-5 inline-flex h-10 items-center justify-center rounded-xl bg-primary-light px-5 text-[13px] font-semibold text-primary hover:bg-[#e6e2ff]"
          >
            Edit Profile
          </Link>
        </Card>
        <div className="lg:col-span-2">
          <Card className="divide-y divide-line/70 p-2">
            {sections.map(({ key, label, description, href, icon: Icon, tone }) => (
              <Link key={key} href={href} className="flex items-center gap-3.5 rounded-xl p-3 hover:bg-primary-50/60">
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
            <form action="/auth/signout" method="post">
              <button type="submit" className="flex w-full items-center gap-3.5 rounded-xl p-3 text-left hover:bg-danger-light/60">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-danger-light text-danger">
                  <LogOut className="h-[18px] w-[18px]" />
                </span>
                <span className="text-sm font-semibold text-danger">Logout</span>
              </button>
            </form>
          </Card>
        </div>
      </div>
    </>
  );
}
