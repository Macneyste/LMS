import type { Metadata } from "next";
import { ClassEditorPage } from "@/components/classes/staff-class-pages";

export const metadata: Metadata = { title: "Edit Class" };

export default async function Page({ params }: { params: Promise<{ classId: string }> }) {
  const { classId } = await params;
  return <ClassEditorPage role="teacher" classId={classId} />;
}
