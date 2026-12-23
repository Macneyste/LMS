import type { Metadata } from "next";
import { StaffClassesPage } from "@/components/classes/staff-class-pages";

export const metadata: Metadata = { title: "Live Classes" };

export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string; course?: string }> }) {
  const { tab, course } = await searchParams;
  return <StaffClassesPage role="teacher" tab={tab} course={course} />;
}
