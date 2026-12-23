import type { Metadata } from "next";
import { ArcGauge } from "@/components/charts/arc-gauge";
import { PerformanceChart } from "@/components/charts/performance-chart";
import { PeriodSelect } from "@/components/dashboard/period-select";
import { CourseIcon } from "@/components/icons";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { IconBox } from "@/components/ui/icon-box";
import { ProgressBar } from "@/components/ui/progress-bar";
import { requireRole } from "@/lib/auth";
import {
  getLearningSnapshot,
  getPerformanceSeries,
  parsePerformanceRange,
  performanceRanges,
} from "@/lib/data/common";
import { getStudentCourses } from "@/lib/data/student";
import { createClient } from "@/lib/supabase/server";
import { toneOf } from "@/lib/utils";

export const metadata: Metadata = { title: "Progress" };

export default async function StudentProgress({ searchParams }: { searchParams: Promise<{ performance?: string }> }) {
  const user = await requireRole("student");
  const range = parsePerformanceRange((await searchParams).performance);
  const supabase = await createClient();
  const [snapshot, performance, courses] = await Promise.all([
    getLearningSnapshot(supabase, "week", { studentId: user.id }),
    getPerformanceSeries(supabase, range, user.timeZone, { studentId: user.id }),
    getStudentCourses(supabase, user.id),
  ]);
  const active = courses.filter((c) => c.enrollmentStatus === "active");
  const message =
    snapshot.completed >= 90 ? "Almost there!" : snapshot.completed >= 50 ? "Keep going!" : snapshot.completed > 0 ? "Great start!" : "Let's begin!";

  return (
    <>
      <PageHeader title="Progress" subtitle="Your learning progress across all courses" backHref="/student/dashboard" />
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-1">
          <Card className="p-5">
            <CardHeader title="Overall Progress" />
            <ArcGauge
              id="overall-progress"
              value={snapshot.completed}
              sweep={180}
              strokeWidth={16}
              colors={["#86d6b1", "#65C69A", "#3fae7c"]}
              trackColor="#EAF7F1"
              className="mx-auto mt-4 w-full max-w-[240px]"
              label="Overall progress"
            >
              <span className="mt-10 text-[30px] font-bold leading-none text-ink">{snapshot.completed}%</span>
              <span className="mt-1 text-xs font-semibold text-success-600">{message}</span>
            </ArcGauge>
            <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-xl bg-background p-2">
                <p className="font-bold text-ink">{snapshot.completed}%</p>
                <p className="text-muted">Completed</p>
              </div>
              <div className="rounded-xl bg-background p-2">
                <p className="font-bold text-ink">{snapshot.inProgress}%</p>
                <p className="text-muted">In progress</p>
              </div>
              <div className="rounded-xl bg-background p-2">
                <p className="font-bold text-ink">{snapshot.notStarted}%</p>
                <p className="text-muted">Not started</p>
              </div>
            </div>
          </Card>
          <Card className="p-5">
            <CardHeader
              title="Performance"
              action={<PeriodSelect param="performance" value={range} options={performanceRanges} />}
            />
            <PerformanceChart data={performance} height={190} id="progress-perf" />
          </Card>
        </div>
        <section className="lg:col-span-2">
          <h2 className="mb-3 text-base font-semibold text-ink">Subjects</h2>
          <ul className="space-y-3">
            {active.map((c) => {
              const tone = toneOf(c.color);
              return (
                <li key={c.id} className="rounded-2xl border border-line/70 bg-card p-4 shadow-card">
                  <div className="flex items-center gap-3.5">
                    <IconBox tone={c.color}>
                      <CourseIcon icon={c.icon} />
                    </IconBox>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-ink">{c.title}</p>
                        <span className={`text-sm font-semibold ${tone.text}`}>{c.progress}%</span>
                      </div>
                      <p className="text-xs text-muted">
                        {c.completedLessons} of {c.totalLessons} lessons completed
                      </p>
                      <ProgressBar value={c.progress} className="mt-2 bg-[#f1f1f7]" barClassName={tone.bar} />
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </>
  );
}
