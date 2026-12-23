import type { Me } from "@learnova/shared-types";
import { useAuth } from "@/lib/auth-store";
import { roleSegment, type Role, type RoleSegment } from "@/lib/types";

export interface ShellUser {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  role: Role;
  segment: RoleSegment;
  timeZone: string;
  me: Me;
}

/** The signed-in user, shaped for the layout components. Only used inside the role shells. */
export function useShell(): { user: ShellUser } {
  const me = useAuth((s) => s.user);
  if (!me) throw new Error("useShell must be used inside a signed-in route");
  return {
    user: {
      id: me.id,
      name: me.fullName || me.email,
      email: me.email,
      avatarUrl: me.avatarUrl,
      role: me.role,
      segment: roleSegment(me.role),
      timeZone: me.timezone,
      me,
    },
  };
}

/** Map an API notification link ("/assignments/x") onto this role's web route. */
export function roleHref(segment: RoleSegment, link: string | null | undefined) {
  if (!link) return null;
  if (/^https?:\/\//i.test(link) || link.startsWith(`/${segment}/`)) return link;
  const path = link.replace(/^\/assignments\/([^/]+)\/submissions$/, "/assignments/$1");
  return `/${segment}${path.startsWith("/") ? path : `/${path}`}`;
}
