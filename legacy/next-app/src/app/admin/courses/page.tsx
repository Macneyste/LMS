import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, Plus } from "lucide-react";
import { ManagedCourseCard } from "@/components/course-admin/managed-course-card";
import { Fab } from "@/components/layout/fab";
import { PageHeader } from "@/components/layout/page-header";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { requireRole } from "@/lib/auth";
import { getManagedCourses } from "@/lib/data/staff";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Courses" };

const filters = ["all", "active", "draft", "archived"] as const;

export default async function AdminCourses({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireRole("admin");
  const raw = (await searchParams).status;
  const status = filters.find((f) => f === raw) ?? "all";
  const supabase = await createClient();
  const courses = await getManagedCourses(supabase, { includeArchived: true });
  const list = status === "all" ? courses : courses.filter((c) => c.status === status);
  return (
    <>
      <PageHeader
        title="Courses"
        subtitle="Create courses, assign teachers and manage content"
        backHref="/admin/dashboard"
        action={
          <ButtonLink href="/admin/courses/new" size="sm">
            <Plus className="h-4 w-4" /> New course
          </ButtonLink>
        }
      />
      <div className="mb-5 flex gap-2 overflow-x-auto">
        {filters.map((f) => (
          <Link
            key={f}
            href={f === "all" ? "/admin/courses" : `/admin/courses?status=${f}`}
            scroll={false}
            className={cn(
              "shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold capitalize",
              status === f ? "bg-primary text-white" : "border border-line bg-card text-ink-soft hover:border-primary/40",
            )}
          >
            {f} <span className="opacity-70">{f === "all" ? courses.length : courses.filter((c) => c.status === f).length}</span>
          </Link>
        ))}
      </div>
      {list.length === 0 ? (
        <EmptyState icon={<BookOpen />} title="No courses here" action={<ButtonLink href="/admin/courses/new" size="sm">Create a course</ButtonLink>} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((c) => (
            <ManagedCourseCard key={c.id} course={c} href={`/admin/courses/${c.id}`} />
          ))}
        </div>
      )}
      <Fab href="/admin/courses/new" label="New course" />
    </>
  );
}
