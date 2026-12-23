import type { Metadata } from "next";
import { CourseManagePage } from "@/components/course-admin/course-pages";

export const metadata: Metadata = { title: "Course" };

export default async function TeacherCourse({
  params,
  searchParams,
}: {
  params: Promise<{ courseId: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const [{ courseId }, { tab }] = await Promise.all([params, searchParams]);
  return <CourseManagePage role="teacher" courseId={courseId} tab={tab} />;
}
