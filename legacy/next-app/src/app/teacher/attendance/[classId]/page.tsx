import type { Metadata } from "next";
import { TakeAttendancePage } from "@/components/attendance/staff-attendance-pages";

export const metadata: Metadata = { title: "Take Attendance" };

export default async function Page({ params }: { params: Promise<{ classId: string }> }) {
  const { classId } = await params;
  return <TakeAttendancePage role="teacher" classId={classId} />;
}
