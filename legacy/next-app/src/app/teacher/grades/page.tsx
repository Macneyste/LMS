import type { Metadata } from "next";
import { StaffGradesPage } from "@/components/grades/staff-grades-page";

export const metadata: Metadata = { title: "Gradebook" };

export default async function Page({ searchParams }: { searchParams: Promise<{ course?: string }> }) {
  const { course } = await searchParams;
  return <StaffGradesPage role="teacher" course={course} />;
}
