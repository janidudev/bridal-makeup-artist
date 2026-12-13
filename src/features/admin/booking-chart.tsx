"use client";
import { memo } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export const BookingChart = memo(function BookingChart({
  data,
}: {
  data: { label: string; count: number }[];
}) {
  return (
    <div className="booking-chart">
      <ResponsiveContainer
        width="100%"
        height="100%"
        minWidth={0}
        minHeight={0}
      >
        <ComposedChart
          data={data}
          margin={{ top: 12, right: 18, bottom: 5, left: 0 }}
          accessibilityLayer
        >
          <defs>
            <linearGradient id="activity-mint" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#9ae6bc" stopOpacity={0.52} />
              <stop offset="100%" stopColor="#c9f4d8" stopOpacity={0.08} />
            </linearGradient>
          </defs>
          <CartesianGrid
            vertical={false}
            stroke="#edf0ed"
            strokeDasharray="3 4"
          />
          <XAxis
            dataKey="label"
            axisLine={false}
            tickLine={false}
            tickMargin={10}
            tick={{ fontSize: "var(--type-caption)", fill: "#64716a" }}
          />
          <YAxis
            width={37}
            axisLine={false}
            tickLine={false}
            allowDecimals={false}
            tick={{ fontSize: "var(--type-caption)", fill: "#64716a" }}
            domain={[0, "dataMax + 1"]}
          />
          <Tooltip
            cursor={{ stroke: "#a7c5b1", strokeDasharray: "4 4" }}
            contentStyle={{
              border: "1px solid #dceadf",
              borderRadius: 10,
              fontSize: "var(--type-note)",
              boxShadow: "0 6px 18px #173e2910",
            }}
            formatter={(value) => [String(value ?? 0), "Bookings"]}
          />
          <Area
            type="monotone"
            dataKey="count"
            stroke="#32875e"
            strokeWidth={2.5}
            fill="url(#activity-mint)"
            dot={{ r: 3, fill: "#fff", stroke: "#32875e", strokeWidth: 2 }}
            activeDot={{
              r: 5,
              fill: "#32875e",
              stroke: "#fff",
              strokeWidth: 2,
            }}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
});
