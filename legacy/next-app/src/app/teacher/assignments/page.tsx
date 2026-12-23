import type { Metadata } from "next";
import { StaffAssignmentsPage } from "@/components/assignments/staff-assignment-pages";

export const metadata: Metadata = { title: "Assignments" };

export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string; course?: string }> }) {
  const { tab, course } = await searchParams;
  return <StaffAssignmentsPage role="teacher" tab={tab} course={course} />;
}
