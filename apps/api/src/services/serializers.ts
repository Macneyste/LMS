import { env } from "../config/env";

/** Turn a stored avatar/thumbnail reference into an absolute URL clients can load. */
export function assetUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  return `${env.API_URL.replace(/\/$/, "")}${value.startsWith("/") ? "" : "/"}${value}`;
}

export function fullName(u: { firstName: string; lastName: string }) {
  return `${u.firstName} ${u.lastName}`.trim();
}

/** "Prof. Mehta" style label used on schedules and course cards. */
export function teacherLabel(u: { firstName: string; lastName: string; teacherProfile?: { title: string | null } | null }) {
  const title = u.teacherProfile?.title;
  return title ? `${title} ${u.lastName}` : fullName(u);
}

interface MeInput {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  avatarUrl: string | null;
  role: "ADMIN" | "TEACHER" | "STUDENT";
  status: string;
  emailVerifiedAt: Date | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  studentProfile: { studentNumber: string; academicLevel: string | null; program: string | null; enrollmentDate: Date } | null;
  teacherProfile: {
    teacherNumber: string;
    title: string | null;
    department: string | null;
    specialization: string | null;
    qualification: string | null;
    biography: string | null;
  } | null;
  adminProfile: { adminNumber: string; jobTitle: string | null; department: string | null } | null;
  setting: { timezone: string; locale: string } | null;
}

export async function serializeMe(u: MeInput) {
  return {
    id: u.id,
    email: u.email,
    firstName: u.firstName,
    lastName: u.lastName,
    fullName: fullName(u),
    phone: u.phone,
    avatarUrl: assetUrl(u.avatarUrl),
    role: u.role,
    status: u.status,
    emailVerified: Boolean(u.emailVerifiedAt),
    lastLoginAt: u.lastLoginAt,
    createdAt: u.createdAt,
    timezone: u.setting?.timezone ?? "UTC",
    locale: u.setting?.locale ?? "en-IN",
    studentProfile: u.studentProfile
      ? { ...u.studentProfile, enrollmentDate: u.studentProfile.enrollmentDate.toISOString().slice(0, 10) }
      : null,
    teacherProfile: u.teacherProfile,
    adminProfile: u.adminProfile,
  };
}

export const userSummarySelect = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  avatarUrl: true,
  role: true,
  teacherProfile: { select: { title: true } },
} as const;

export function userSummary(u: {
  id: string;
  firstName: string;
  lastName: string;
  email?: string;
  avatarUrl: string | null;
  role: string;
  teacherProfile?: { title: string | null } | null;
}) {
  return {
    id: u.id,
    firstName: u.firstName,
    lastName: u.lastName,
    fullName: fullName(u),
    displayName: u.role === "TEACHER" ? teacherLabel(u) : fullName(u),
    email: u.email,
    avatarUrl: assetUrl(u.avatarUrl),
    role: u.role,
  };
}
