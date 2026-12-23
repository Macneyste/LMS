import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AccountPanel } from "@/components/admin/account-panel";
import { EnrollPanel } from "@/components/admin/enroll-panel";
import { StudentDetailPage } from "@/components/students/student-detail-page";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { EnrollmentStatus, Role } from "@/lib/types";

export const metadata: Metadata = { title: "Student" };

export default async function AdminStudent({ params }: { params: Promise<{ studentId: string }> }) {
  const user = await requireRole("admin");
  const { studentId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(studentId)) notFound();
  const supabase = await createClient();
  const [{ data: profile }, { data: enrollments }, { data: courses }] = await Promise.all([
    supabase.from("profiles").select("id, full_name, email, role, status").eq("id", studentId).maybeSingle(),
    supabase.from("enrollments").select("id, status, course:courses(id, title, code)").eq("student_id", studentId).order("created_at"),
    supabase.from("courses").select("id, title").neq("status", "archived").order("title"),
  ]);
  if (!profile || profile.role !== "student") notFound();
  return (
    <StudentDetailPage
      role="admin"
      studentId={studentId}
      aside={
        <>
          <EnrollPanel
            studentId={studentId}
            enrollments={(enrollments ?? []) as unknown as { id: string; status: EnrollmentStatus; course: { id: string; title: string; code: string } }[]}
            courses={courses ?? []}
          />
          <AccountPanel user={{ ...profile, role: profile.role as Role }} isSelf={profile.id === user.id} />
        </>
      }
    />
  );
}
