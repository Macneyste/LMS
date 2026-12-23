import type { Metadata } from "next";
import { StudentDetailPage } from "@/components/students/student-detail-page";

export const metadata: Metadata = { title: "Student" };

export default async function Page({ params }: { params: Promise<{ studentId: string }> }) {
  const { studentId } = await params;
  return <StudentDetailPage role="teacher" studentId={studentId} />;
}
