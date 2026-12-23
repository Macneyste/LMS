"use client";

import Link from "next/link";
import { LogOut, MoreVertical } from "lucide-react";
import { Dropdown, menuItemClass } from "@/components/ui/dropdown";
import { cn } from "@/lib/utils";

/** Three-dot menu on the Profile screen listing every settings section. */
export function SettingsMenu({ items }: { items: { label: string; href: string }[] }) {
  return (
    <Dropdown
      label="Settings menu"
      trigger={({ toggle }) => (
        <button
          type="button"
          onClick={toggle}
          aria-label="More options"
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-card text-ink shadow-card"
        >
          <MoreVertical className="h-5 w-5" />
        </button>
      )}
    >
      {(close) => (
        <>
          {items.map((item) => (
            <Link key={item.href} href={item.href} onClick={close} className={menuItemClass}>
              {item.label}
            </Link>
          ))}
          <form action="/auth/signout" method="post">
            <button type="submit" className={cn(menuItemClass, "text-danger hover:text-danger [&>svg]:text-danger")}>
              <LogOut /> Logout
            </button>
          </form>
        </>
      )}
    </Dropdown>
  );
}
