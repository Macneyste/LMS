import type { Metadata } from "next";
import { AssignmentEditorPage } from "@/components/assignments/staff-assignment-pages";

export const metadata: Metadata = { title: "New Assignment" };

export default async function Page({ searchParams }: { searchParams: Promise<{ course?: string }> }) {
  const { course } = await searchParams;
  return <AssignmentEditorPage role="teacher" course={course} />;
}
