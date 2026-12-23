import { TrendingUp } from "lucide-react";
import { PerformanceChart, type PerformanceDatum } from "@/components/charts/performance-chart";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { performanceRanges, type PerformanceRange } from "@/lib/data/common";
import { cn } from "@/lib/utils";
import { PeriodSelect } from "./period-select";

export function PerformanceCard({
  data,
  range,
  title = "Performance Overview",
  className,
  height = 230,
}: {
  data: PerformanceDatum[];
  range: PerformanceRange;
  title?: string;
  className?: string;
  height?: number;
}) {
  const hasData = data.some((d) => d.value != null);
  return (
    <Card className={cn("flex flex-col p-5", className)}>
      <CardHeader
        title={title}
        icon={<TrendingUp />}
        action={<PeriodSelect param="performance" value={range} options={performanceRanges} />}
      />
      <div className="mt-2 flex-1">
        {hasData ? (
          <PerformanceChart data={data} height={height} />
        ) : (
          <EmptyState icon={<TrendingUp />} title="No graded work yet" description="Scores will appear here once assignments are graded." />
        )}
      </div>
    </Card>
  );
}
