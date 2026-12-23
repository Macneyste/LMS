import type { Metadata } from "next";
import { LessonEditorPage } from "@/components/course-admin/course-pages";

export const metadata: Metadata = { title: "Edit Lesson" };

export default async function Page({ params }: { params: Promise<{ courseId: string; lessonId: string }> }) {
  const { courseId, lessonId } = await params;
  return <LessonEditorPage role="admin" courseId={courseId} lessonId={lessonId} />;
}
