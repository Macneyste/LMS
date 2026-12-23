import type { Metadata } from "next";
import { StaffClassDetailPage } from "@/components/classes/staff-class-pages";

export const metadata: Metadata = { title: "Class Details" };

export default async function Page({ params }: { params: Promise<{ classId: string }> }) {
  const { classId } = await params;
  return <StaffClassDetailPage role="teacher" classId={classId} />;
}
