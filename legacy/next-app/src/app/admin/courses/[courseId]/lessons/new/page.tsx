import type { Metadata } from "next";
import { LessonEditorPage } from "@/components/course-admin/course-pages";

export const metadata: Metadata = { title: "New Lesson" };

export default async function Page({ params, searchParams }: { params: Promise<{ courseId: string }>; searchParams: Promise<{ module?: string }> }) {
  const [{ courseId }, { module }] = await Promise.all([params, searchParams]);
  return <LessonEditorPage role="admin" courseId={courseId} moduleId={module} />;
}
