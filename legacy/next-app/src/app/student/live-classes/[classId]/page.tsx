import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ClassDetails } from "@/components/classes/class-details";
import { PageHeader } from "@/components/layout/page-header";
import { requireRole } from "@/lib/auth";
import { getClassById, resolveFileUrl } from "@/lib/data/common";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Class Details" };

export default async function StudentClassPage({ params }: { params: Promise<{ classId: string }> }) {
  const { classId } = await params;
  const user = await requireRole("student");
  const supabase = await createClient();
  const item = await getClassById(supabase, classId);
  if (!item) notFound();
  const recordingSrc = await resolveFileUrl(supabase, item.recording_url);

  return (
    <>
      <PageHeader title={item.course?.title ?? item.title} subtitle="Class details" backHref="/student/live-classes" />
      <ClassDetails item={item} timeZone={user.timeZone} recordingSrc={recordingSrc} />
    </>
  );
}
