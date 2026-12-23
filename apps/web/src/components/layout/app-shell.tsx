import { Navigate, Outlet, useLocation } from "react-router";
import type { Role } from "@learnova/constants";
import { PageLoader } from "@/components/ui/query-state";
import { useAuth } from "@/lib/auth-store";
import { useRealtime } from "@/lib/realtime";
import { roleSegment } from "@/lib/types";
import { MobileNav } from "./mobile-nav";
import { Sidebar } from "./sidebar";

/**
 * Shared chrome for one role: sidebar, content area and bottom nav.
 * The role comes from the server session; a user who opens another role's
 * URL is sent to their own dashboard (the API enforces access regardless).
 */
export function RoleShell({ role }: { role: Role }) {
  const { status, user } = useAuth();
  const location = useLocation();
  useRealtime(status === "authenticated" ? user?.id : null);

  if (status === "loading") return <PageLoader />;
  if (status === "expired") return <Navigate to={`/session-expired?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  if (user.role !== role) return <Navigate to={`/${roleSegment(user.role)}/dashboard`} replace />;

  return (
    <div className="flex min-h-dvh bg-background">
      <Sidebar />
      <main className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-[1320px] px-5 pb-28 pt-6 sm:px-6 md:px-8 md:pb-10 md:pt-7">
          <Outlet />
        </div>
      </main>
      <MobileNav />
    </div>
  );
}

/** "/" sends people to their dashboard or the sign-in screen. */
export function HomeRedirect() {
  const { status, user } = useAuth();
  if (status === "loading") return <PageLoader />;
  if (status === "expired") return <Navigate to="/session-expired" replace />;
  return <Navigate to={user ? `/${roleSegment(user.role)}/dashboard` : "/login"} replace />;
}
