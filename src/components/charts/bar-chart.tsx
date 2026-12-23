"use client";

import {
  Bar,
  BarChart as RBarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Legend,
} from "recharts";

export interface BarSeries {
  key: string;
  label: string;
  color: string;
}

/** Rounded vertical bars in the Learnova purple / blue palette. */
export function BarChart({
  data,
  series,
  xKey = "label",
  height = 200,
  domain,
  showLegend = false,
  valueSuffix = "",
  barSize = 12,
}: {
  data: Record<string, string | number | null>[];
  series: BarSeries[];
  xKey?: string;
  height?: number;
  domain?: [number, number];
  showLegend?: boolean;
  valueSuffix?: string;
  barSize?: number;
}) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <RBarChart data={data} margin={{ top: 8, right: 4, left: -22, bottom: 0 }} barGap={4}>
          <CartesianGrid vertical={false} stroke="#EEEEF6" strokeDasharray="4 6" />
          <XAxis dataKey={xKey} axisLine={false} tickLine={false} tick={{ fill: "#858598", fontSize: 11 }} dy={6} />
          <YAxis
            axisLine={false}
            tickLine={false}
            tick={{ fill: "#B4B4C4", fontSize: 11 }}
            domain={domain ?? [0, "auto"]}
            tickCount={5}
            width={44}
          />
          <Tooltip
            cursor={{ fill: "#F6F5FF" }}
            contentStyle={{
              borderRadius: 12,
              border: "1px solid #EEEEF6",
              boxShadow: "0 12px 40px -12px rgba(21,21,43,.18)",
              fontSize: 12,
            }}
            formatter={(value, name) => [`${value}${valueSuffix}`, name]}
          />
          {showLegend ? (
            <Legend
              iconType="circle"
              iconSize={8}
              wrapperStyle={{ fontSize: 12, color: "#858598", paddingTop: 8 }}
            />
          ) : null}
          {series.map((s) => (
            <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} radius={[6, 6, 6, 6]} barSize={barSize} />
          ))}
        </RBarChart>
      </ResponsiveContainer>
    </div>
  );
}
