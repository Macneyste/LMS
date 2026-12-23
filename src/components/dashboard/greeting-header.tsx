import { HeaderActions } from "@/components/layout/page-header";
import { greetingFor } from "@/lib/dates";

/** “Good Morning, / Ananya Sharma 👋 / Let's make today productive!” */
export function GreetingHeader({ name, timeZone, tagline }: { name: string; timeZone: string; tagline: string }) {
  return (
    <header className="mb-7 hidden items-center justify-between gap-6 md:flex">
      <div className="min-w-0">
        <p className="text-sm font-medium text-muted">{greetingFor(timeZone)},</p>
        <h1 className="mt-0.5 truncate text-[26px] font-bold leading-tight tracking-tight text-ink">
          {name} <span aria-hidden>👋</span>
        </h1>
        <p className="mt-1 text-sm text-muted">{tagline}</p>
      </div>
      <HeaderActions />
    </header>
  );
}
