import { useState } from "react";
import { View, type LayoutChangeEvent } from "react-native";
import Svg, { G, Line, Rect, Text as SvgText } from "react-native-svg";
import { colors } from "@learnova/design-tokens";

export interface BarDatum {
  label: string;
  value: number | null;
}

/** Monthly scores as bars. Months without data show an empty slot, never a zero bar. */
export function BarChart({ data, height = 170, max = 100, color = colors.primary, suffix = "" }: { data: BarDatum[]; height?: number; max?: number; color?: string; suffix?: string }) {
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const top = 20;
  const bottom = 22;
  const plot = height - top - bottom;
  const slot = data.length ? width / data.length : 0;
  const bar = Math.min(26, slot * 0.5);
  const summary = data.map((d) => `${d.label}: ${d.value == null ? "no data" : `${Math.round(d.value)}${suffix}`}`).join(", ");

  return (
    <View onLayout={onLayout} accessible accessibilityLabel={`Chart. ${summary}`} style={{ height }}>
      {width > 0 ? (
        <Svg width={width} height={height}>
          {[0, 0.5, 1].map((t) => (
            <Line key={t} x1={0} x2={width} y1={top + plot * t} y2={top + plot * t} stroke={colors.line} strokeDasharray="4 6" />
          ))}
          {data.map((d, i) => {
            const x = i * slot + (slot - bar) / 2;
            const h = d.value == null ? 0 : Math.max(2, (Math.min(d.value, max) / max) * plot);
            const last = i === data.length - 1;
            return (
              <G key={d.label + i}>
                {d.value != null ? <Rect x={x} y={top + plot - h} width={bar} height={h} rx={6} fill={color} opacity={last ? 1 : 0.55} /> : null}
                {d.value != null && last ? (
                  <SvgText x={x + bar / 2} y={top + plot - h - 6} fontSize={11} fontWeight="700" fill={colors.ink} textAnchor="middle">
                    {`${Math.round(d.value)}${suffix}`}
                  </SvgText>
                ) : null}
                <SvgText x={x + bar / 2} y={height - 6} fontSize={11} fill={colors.muted} textAnchor="middle">
                  {d.label}
                </SvgText>
              </G>
            );
          })}
        </Svg>
      ) : null}
    </View>
  );
}
