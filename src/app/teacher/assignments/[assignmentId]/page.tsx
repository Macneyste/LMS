import type { Metadata } from "next";
import { StaffAssignmentDetailPage } from "@/components/assignments/staff-assignment-pages";

export const metadata: Metadata = { title: "Assignment" };

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ assignmentId: string }>;
  searchParams: Promise<{ submission?: string }>;
}) {
  const [{ assignmentId }, { submission }] = await Promise.all([params, searchParams]);
  return <StaffAssignmentDetailPage role="teacher" assignmentId={assignmentId} submissionId={submission} />;
}
