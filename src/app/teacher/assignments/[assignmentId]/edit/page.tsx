import type { Metadata } from "next";
import { AssignmentEditorPage } from "@/components/assignments/staff-assignment-pages";

export const metadata: Metadata = { title: "Edit Assignment" };

export default async function Page({ params }: { params: Promise<{ assignmentId: string }> }) {
  const { assignmentId } = await params;
  return <AssignmentEditorPage role="teacher" assignmentId={assignmentId} />;
}
