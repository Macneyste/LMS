import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Course, Lesson, LessonProgress, Module } from "@/lib/types";

export interface ModuleWithLessons extends Module {
  lessons: Lesson[];
}

export async function getCourseWithModules(supabase: SupabaseClient, courseId: string) {
  const [{ data: course }, { data: modules }] = await Promise.all([
    supabase.from("courses").select("*").eq("id", courseId).maybeSingle(),
    supabase
      .from("modules")
      .select("*, lessons(*)")
      .eq("course_id", courseId)
      .order("position", { ascending: true }),
  ]);
  if (!course) return null;
  const sorted = ((modules ?? []) as ModuleWithLessons[]).map((m) => ({
    ...m,
    lessons: [...(m.lessons ?? [])].sort((a, b) => a.position - b.position),
  }));
  return { course: course as Course, modules: sorted };
}

export async function getLessonProgressMap(supabase: SupabaseClient, studentId: string, lessonIds: string[]) {
  if (!lessonIds.length) return new Map<string, LessonProgress>();
  const { data } = await supabase
    .from("lesson_progress")
    .select("*")
    .eq("student_id", studentId)
    .in("lesson_id", lessonIds);
  return new Map(((data ?? []) as LessonProgress[]).map((p) => [p.lesson_id, p]));
}

export function isEmbeddableVideo(url: string) {
  return /youtube\.com|youtu\.be|vimeo\.com/i.test(url);
}

export function toEmbedUrl(url: string) {
  const yt = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([\w-]{6,})/i);
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt[1]}`;
  const vimeo = url.match(/vimeo\.com\/(\d+)/i);
  if (vimeo) return `https://player.vimeo.com/video/${vimeo[1]}`;
  return url;
}
