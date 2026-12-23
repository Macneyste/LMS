import { Link, useNavigate } from "react-router";
import { LogOut, MoreVertical } from "lucide-react";
import { Dropdown, menuItemClass } from "@/components/ui/dropdown";
import { useAuth } from "@/lib/auth-store";
import { cn } from "@/lib/utils";

/** Three-dot menu on the Profile screen listing every settings section. */
export function SettingsMenu({ items }: { items: { label: string; href: string }[] }) {
  const navigate = useNavigate();
  const signOut = useAuth((s) => s.signOut);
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
            <Link key={item.href} to={item.href} onClick={close} className={menuItemClass}>
              {item.label}
            </Link>
          ))}
          <button
            type="button"
            onClick={async () => {
              close();
              await signOut();
              navigate("/login?notice=signed-out", { replace: true });
            }}
            className={cn(menuItemClass, "text-danger hover:text-danger [&>svg]:text-danger")}
          >
            <LogOut /> Logout
          </button>
        </>
      )}
    </Dropdown>
  );
}
