"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, LogOut, Settings, User } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Avatar } from "@/components/ui/avatar";
import { Dropdown, menuItemClass } from "@/components/ui/dropdown";
import { cn } from "@/lib/utils";
import { isActivePath, sidebarNav } from "./navigation";
import { useShell } from "./shell-context";

export function Sidebar() {
  const pathname = usePathname();
  const { user } = useShell();
  const items = sidebarNav[user.role];
  const home = `/${user.role}/dashboard`;
  const settings = `/${user.role}/settings`;

  return (
    <aside className="sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-card md:flex md:w-[84px] lg:w-[248px]">
      <div className="flex h-[84px] items-center px-6 md:justify-center lg:justify-start">
        <Logo href={home} className="lg:flex" compact={false} />
      </div>

      <nav aria-label="Main" className="scrollbar-none flex-1 overflow-y-auto px-4 pb-4">
        <ul className="space-y-1">
          {items.map((item) => {
            const active = isActivePath(pathname, item.href);
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  title={item.label}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "group flex h-11 items-center gap-3 rounded-xl px-3.5 text-[14px] transition-colors md:justify-center lg:justify-start",
                    active
                      ? "bg-primary-light font-semibold text-ink"
                      : "font-medium text-ink-soft hover:bg-primary-50 hover:text-ink",
                  )}
                >
                  <Icon
                    className={cn(
                      "h-[19px] w-[19px] shrink-0",
                      active ? "text-primary" : "text-muted group-hover:text-ink-soft",
                    )}
                    strokeWidth={active ? 2.1 : 1.8}
                  />
                  <span className="md:hidden lg:inline">{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="border-t border-line p-4">
        <Dropdown
          side="top"
          align="left"
          label="Account"
          className="w-56"
          trigger={({ toggle, open }) => (
            <button
              type="button"
              onClick={toggle}
              aria-expanded={open}
              className="flex w-full items-center gap-3 rounded-xl p-1.5 text-left hover:bg-primary-50 md:justify-center lg:justify-start"
            >
              <Avatar name={user.name} src={user.avatarUrl} size={40} />
              <span className="min-w-0 flex-1 md:hidden lg:block">
                <span className="block truncate text-sm font-semibold text-ink">{user.name}</span>
                <span className="block text-xs text-muted">View Profile</span>
              </span>
              <ChevronDown
                className={cn("h-4 w-4 text-muted transition-transform md:hidden lg:block", open && "rotate-180")}
              />
            </button>
          )}
        >
          {(close) => (
            <>
              <Link href={`${settings}/profile`} onClick={close} className={menuItemClass}>
                <User /> View Profile
              </Link>
              <Link href={settings} onClick={close} className={menuItemClass}>
                <Settings /> Settings
              </Link>
              <form action="/auth/signout" method="post">
                <button type="submit" className={cn(menuItemClass, "text-danger hover:text-danger [&>svg]:text-danger")}>
                  <LogOut /> Logout
                </button>
              </form>
            </>
          )}
        </Dropdown>
      </div>
    </aside>
  );
}
