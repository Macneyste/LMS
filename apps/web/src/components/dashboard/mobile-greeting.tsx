import { Link } from "react-router";
import { NotificationButton } from "@/components/layout/notification-button";
import { Avatar } from "@/components/ui/avatar";
import { firstName } from "@/lib/utils";

/** Phone dashboard header for teachers and admins. */
export function MobileGreeting({ name, avatarUrl, tagline, profileHref }: { name: string; avatarUrl: string | null; tagline: string; profileHref: string }) {
  return (
    <header className="mb-6 flex items-center justify-between gap-4 md:hidden">
      <Link to={profileHref} className="flex min-w-0 items-center gap-3">
        <Avatar name={name} src={avatarUrl} size={46} ring />
        <div className="min-w-0">
          <h1 className="truncate text-[20px] font-bold tracking-tight text-ink">
            Hi, {firstName(name)} <span aria-hidden>👋</span>
          </h1>
          <p className="truncate text-[13px] text-muted">{tagline}</p>
        </div>
      </Link>
      <NotificationButton />
    </header>
  );
}
