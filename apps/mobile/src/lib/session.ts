import type { Me, Role } from "@learnova/shared-types";
import { useAuth } from "./auth";

/** The signed-in user. Only used under the role layouts, which guarantee one. */
export function useMe(): Me {
  const user = useAuth((s) => s.user);
  if (!user) throw new Error("useMe must be used inside a signed-in screen");
  return user;
}

export function useZone() {
  return useAuth((s) => s.user?.timezone ?? "UTC");
}

export type Segment = "student" | "teacher" | "admin";

export const segmentOf = (role: Role): Segment => role.toLowerCase() as Segment;

export const homeFor = (role: Role) => `/${segmentOf(role)}` as const;
