import type { Metadata } from "next";
import { Award, Star } from "lucide-react";
import { BarChart } from "@/components/charts/bar-chart";
import { CourseIcon } from "@/components/icons";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { IconBox } from "@/components/ui/icon-box";
import { requireRole } from "@/lib/auth";
import { computeGpa, getClassAverages, getGradeSummary, gpaLabel } from "@/lib/data/grades";
import { getStudentCourses } from "@/lib/data/student";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Grades" };

export default async function StudentGrades() {
  const user = await requireRole("student");
  const supabase = await createClient();
  const [courses, summary] = await Promise.all([getStudentCourses(supabase, user.id), getGradeSummary(supabase, { studentId: user.id })]);
  const byCourse = new Map(summary.map((s) => [s.course_id, s]));
  const graded = courses.filter((c) => byCourse.has(c.id));
  const gpa = computeGpa(summary);
  const current = graded.filter((c) => c.enrollmentStatus === "active");
  const past = graded.filter((c) => c.enrollmentStatus !== "active");
  const chartCourses = current.length ? current : graded;
  const classAvg = await getClassAverages(supabase, chartCourses.map((c) => c.id));

  const chartData = chartCourses.map((c) => ({
    label: c.code,
    you: byCourse.get(c.id)?.grade_points ?? 0,
    average: classAvg.get(c.id) ?? 0,
  }));

  const SubjectList = ({ list }: { list: typeof graded }) => (
    <ul className="space-y-3">
      {list.map((c) => {
        const g = byCourse.get(c.id)!;
        return (
          <li key={c.id} className="flex items-center gap-3.5 rounded-2xl border border-line/70 bg-card p-3.5 shadow-card">
            <IconBox tone={c.color}>
              <CourseIcon icon={c.icon} />
            </IconBox>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink">{c.title}</p>
              <p className="text-xs text-muted">{g.graded_count} graded · {g.average_percent}% average</p>
            </div>
            <span className="w-9 text-center text-sm font-bold text-primary">{g.letter}</span>
            <span className="w-10 text-right text-sm font-semibold text-ink">{g.grade_points.toFixed(1)}</span>
          </li>
        );
      })}
    </ul>
  );

  return (
    <>
      <PageHeader title="Grades" subtitle="Calculated from your graded assignments" backHref="/student/dashboard" />
      {summary.length === 0 ? (
        <EmptyState icon={<Award />} title="No grades yet" description="Your GPA appears once your first assignment is graded." />
      ) : (
        <div className="grid gap-5 lg:grid-cols-3">
          <div className="space-y-5">
            <Card className="flex items-center gap-4 p-5">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-muted">GPA</p>
                <p className="mt-1 text-[32px] font-bold leading-none text-ink">
                  {gpa?.toFixed(1)} <span className="text-base font-medium text-muted">/ 10</span>
                </p>
                <p className="mt-2 text-sm font-semibold text-success-600">{gpaLabel(gpa)}</p>
              </div>
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-success-light text-success-600">
                <Star className="h-7 w-7 fill-current" />
              </span>
            </Card>
            <Card className="p-5">
              <CardHeader title="Subject Performance" />
              <div className="mt-3 flex items-center gap-4 text-xs text-muted">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-primary" /> You
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-info" /> Class average
                </span>
              </div>
              <BarChart
                data={chartData}
                series={[
                  { key: "you", label: "You", color: "#6C5CE7" },
                  { key: "average", label: "Class average", color: "#6496F5" },
                ]}
                domain={[0, 10]}
                height={210}
              />
            </Card>
          </div>
          <div className="space-y-6 lg:col-span-2">
            <section>
              <h2 className="mb-3 text-base font-semibold text-ink">Subjects</h2>
              <SubjectList list={current.length ? current : graded} />
            </section>
            {current.length && past.length ? (
              <section>
                <h2 className="mb-3 text-base font-semibold text-ink">Completed Courses</h2>
                <SubjectList list={past} />
              </section>
            ) : null}
          </div>
        </div>
      )}
    </>
  );
}
