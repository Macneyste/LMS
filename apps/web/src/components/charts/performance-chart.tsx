import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export interface PerformanceDatum {
  label: string;
  value: number | null;
}

interface DotProps {
  cx?: number;
  cy?: number;
  index?: number;
  value?: number | null;
}

/** Smooth purple line with a soft area gradient and a highlighted final value. */
export function PerformanceChart({
  data,
  height = 220,
  color = "#6C5CE7",
  id = "perf",
}: {
  data: PerformanceDatum[];
  height?: number;
  color?: string;
  id?: string;
}) {
  const values = data.map((d) => d.value).filter((v): v is number => v != null);
  const lastIndex = data.reduce((acc, d, i) => (d.value != null ? i : acc), -1);
  const min = values.length ? Math.max(0, Math.floor((Math.min(...values) - 15) / 10) * 10) : 0;

  const renderDot = (props: DotProps) => {
    const { cx, cy, index } = props;
    // Area points carry [baseline, value] pairs, so read the score from the row itself.
    const value = index == null ? null : data[index]?.value;
    if (cx == null || cy == null || value == null) return <g key={`dot-${index}`} />;
    if (index === lastIndex) {
      const text = Math.round(value).toString();
      return (
        <g key={`dot-${index}`}>
          <circle cx={cx} cy={cy} r={10} fill={color} fillOpacity={0.15} />
          <circle cx={cx} cy={cy} r={5.5} fill="#fff" stroke={color} strokeWidth={3} />
          <g transform={`translate(${cx}, ${cy - 26})`}>
            <rect x={-18} y={-13} width={36} height={24} rx={8} fill={color} />
            <path d="M -5 11 L 0 16 L 5 11 Z" fill={color} />
            <text x={0} y={4} textAnchor="middle" fontSize={12} fontWeight={700} fill="#fff">
              {text}
            </text>
          </g>
        </g>
      );
    }
    return <circle key={`dot-${index}`} cx={cx} cy={cy} r={3.5} fill="#fff" stroke={color} strokeWidth={2} />;
  };

  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 36, right: 22, left: -18, bottom: 0 }}>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.28} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="#EEEEF6" strokeDasharray="4 6" />
          <XAxis
            dataKey="label"
            axisLine={false}
            tickLine={false}
            tick={{ fill: "#858598", fontSize: 11 }}
            dy={8}
            interval="preserveStartEnd"
          />
          <YAxis
            domain={[min, 100]}
            axisLine={false}
            tickLine={false}
            tick={{ fill: "#B4B4C4", fontSize: 11 }}
            tickCount={4}
            width={44}
          />
          <Tooltip
            cursor={{ stroke: color, strokeOpacity: 0.2, strokeWidth: 1 }}
            contentStyle={{
              borderRadius: 12,
              border: "1px solid #EEEEF6",
              boxShadow: "0 12px 40px -12px rgba(21,21,43,.18)",
              fontSize: 12,
            }}
            formatter={(value) => [`${Math.round(Number(value))}%`, "Score"]}
          />
          <Area
            type="monotone"
            dataKey="value"
            stroke={color}
            strokeWidth={2.5}
            fill={`url(#${id})`}
            connectNulls
            dot={renderDot}
            activeDot={{ r: 5, fill: color, stroke: "#fff", strokeWidth: 2 }}
            isAnimationActive
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
