import type { Metadata } from "next";
import { ClassEditorPage } from "@/components/classes/staff-class-pages";

export const metadata: Metadata = { title: "Schedule Class" };

export default async function Page({ searchParams }: { searchParams: Promise<{ date?: string; course?: string }> }) {
  const { date, course } = await searchParams;
  return <ClassEditorPage role="teacher" date={date} course={course} />;
}
