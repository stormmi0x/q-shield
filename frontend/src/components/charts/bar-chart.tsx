"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const AXIS = { fill: "#cbd5e1", fontSize: 13 };

function CustomTooltip({
  active,
  payload,
  label,
  unit,
}: {
  active?: boolean;
  payload?: { value: number }[];
  label?: string;
  unit: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-sm shadow-xl">
      <div className="font-medium text-slate-200">{label}</div>
      <div className="font-mono text-brand">
        {payload[0].value.toLocaleString()} {unit}
      </div>
    </div>
  );
}

export function MetricBarChart({
  data,
  unit,
  highlightName,
  defaultColor = "#22d3ee",
  highlightColor = "#10b981",
}: {
  data: { name: string; value: number }[];
  unit: string;
  highlightName?: string;
  defaultColor?: string;
  highlightColor?: string;
}) {
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ left: 0, right: 8, top: 10 }}>
          <CartesianGrid stroke="#162a35" vertical={false} />
          <XAxis dataKey="name" tick={AXIS} interval={0} />
          <YAxis tick={AXIS} />
          <Tooltip content={<CustomTooltip unit={unit} />} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
          <Bar dataKey="value" radius={[5, 5, 0, 0]}>
            {data.map((d) => (
              <Cell
                key={d.name}
                fill={highlightName && d.name === highlightName ? highlightColor : defaultColor}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
