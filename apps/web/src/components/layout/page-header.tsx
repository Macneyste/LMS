import type { ReactNode } from "react";
import { Suspense } from "react";
import { MobileHeader } from "./mobile-header";
import { NotificationButton } from "./notification-button";
import { SearchInput } from "./search-input";

export function HeaderActions() {
  return (
    <div className="flex items-center gap-3">
      <Suspense fallback={<div className="h-11 w-[300px] rounded-xl border border-line bg-card" />}>
        <SearchInput className="w-[240px] xl:w-[320px]" />
      </Suspense>
      <NotificationButton />
    </div>
  );
}

/**
 * Standard page header: title on the left with search + notifications on the
 * right (desktop); back arrow + title on phones.
 */
export function PageHeader({
  title,
  subtitle,
  backHref,
  action,
  mobileAction,
  hideMobile,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  backHref?: string;
  action?: ReactNode;
  mobileAction?: ReactNode;
  hideMobile?: boolean;
}) {
  return (
    <>
      {hideMobile ? null : <MobileHeader title={title} backHref={backHref} action={mobileAction ?? action} />}
      <header className="mb-6 hidden items-center justify-between gap-6 md:flex">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold tracking-tight text-ink">{title}</h1>
          {subtitle ? <p className="mt-1 text-sm text-muted">{subtitle}</p> : null}
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {action}
          <HeaderActions />
        </div>
      </header>
    </>
  );
}
