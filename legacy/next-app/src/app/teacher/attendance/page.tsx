import type { Metadata } from "next";
import { StaffAttendancePage } from "@/components/attendance/staff-attendance-pages";

export const metadata: Metadata = { title: "Attendance" };

export default async function Page({ searchParams }: { searchParams: Promise<{ course?: string }> }) {
  const { course } = await searchParams;
  return <StaffAttendancePage role="teacher" course={course} />;
}
