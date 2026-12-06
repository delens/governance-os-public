import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Severity } from "@/domain/types";

/** Stacked bars of findings by category and severity. Loaded on demand (see charts.tsx), because the charting library is large. */
export default function CategoryChartImpl({ data, order, colors, onPick }: { data: Record<string, string | number>[]; order: Severity[]; colors: Record<Severity, string>; onPick: (category: string) => void }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }} onClick={(e) => { const c = (e as { activeLabel?: string } | null)?.activeLabel; if (c) onPick(c); }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
        <XAxis dataKey="category" tick={{ fontSize: 11 }} />
        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
        <Tooltip cursor={{ fill: "var(--muted)" }} />
        <Legend wrapperStyle={{ fontSize: 11 }} />
        {order.map((s) => <Bar key={s} dataKey={s} stackId="a" fill={colors[s]} className="cursor-pointer" />)}
      </BarChart>
    </ResponsiveContainer>
  );
}
