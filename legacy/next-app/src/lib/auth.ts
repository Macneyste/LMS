import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { safeTimeZone } from "@/lib/dates";
import type { Profile, Role, UserSettings } from "@/lib/types";

export interface SessionUser {
  id: string;
  email: string;
  profile: Profile;
  settings: UserSettings | null;
  timeZone: string;
}

export function dashboardPath(role: Role) {
  return `/${role}/dashboard`;
}

/**
 * The signed-in user with their profile and settings, verified with the
 * Supabase Auth server. Memoised for the lifetime of a single request.
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const [{ data: profile }, { data: settings }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase.from("user_settings").select("*").eq("user_id", user.id).maybeSingle(),
  ]);

  if (!profile) return null;

  return {
    id: user.id,
    email: user.email ?? profile.email,
    profile: profile as Profile,
    settings: (settings as UserSettings | null) ?? null,
    timeZone: safeTimeZone((settings as UserSettings | null)?.timezone),
  };
});

/** Require any signed-in, active user. */
export async function requireUser() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.profile.status !== "active") redirect("/auth/signout?reason=inactive");
  return user;
}

/** Require a signed-in user with a specific role; others go to their own dashboard. */
export async function requireRole(role: Role) {
  const user = await requireUser();
  if (user.profile.role !== role) redirect(dashboardPath(user.profile.role));
  return user;
}

export class AuthorizationError extends Error {}

/**
 * Authorisation for Server Actions and Route Handlers. Throws when the caller
 * is signed out, inactive or not one of the allowed roles. RLS still applies
 * to every query made with the returned client.
 */
export async function authorize(roles?: Role[]) {
  const user = await getSessionUser();
  if (!user || user.profile.status !== "active") {
    throw new AuthorizationError("Your session has expired. Please sign in again.");
  }
  if (roles && !roles.includes(user.profile.role)) {
    throw new AuthorizationError("You do not have permission to do that.");
  }
  const supabase = await createClient();
  return { user, supabase };
}
