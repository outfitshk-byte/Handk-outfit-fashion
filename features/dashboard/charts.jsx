"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatMoney } from "@/lib/currency";

export function DashboardCharts({ data, currency, showProfit }) {
  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data}>
          <defs>
            <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#c4a035" stopOpacity={0.4} />
              <stop offset="100%" stopColor="#c4a035" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: "var(--muted)" }} />
          <YAxis tick={{ fontSize: 11, fill: "var(--muted)" }} />
          <Tooltip
            formatter={(value, name) => [formatMoney(value, currency), name]}
            contentStyle={{
              background: "var(--card)",
              border: "1px solid var(--border)",
              borderRadius: 10,
            }}
          />
          <Area type="monotone" dataKey="sales" stroke="#c4a035" fill="url(#salesFill)" name="Sales" />
          {showProfit ? (
            <Area type="monotone" dataKey="profit" stroke="#3dba78" fill="transparent" name="Profit" />
          ) : null}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
