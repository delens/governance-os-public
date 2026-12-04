import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Legend, Tooltip } from "recharts";
import type { DomainScore } from "@/domain/engine/maturity";

const SHORT: Record<string, string> = { "Decide & be accountable": "Decide", "Trust the data": "Trust", "Know your data": "Know", "Protect & use responsibly": "Protect", "Run the data estate": "Estate", "Make it stick": "Adopt" };
const short = (d: string) => SHORT[d] ?? d;

/** Practice radar: current score vs target per mission (0–5). */
export default function MaturityRadarChart({ data, height = 280, legend = true }: { data: DomainScore[]; height?: number; legend?: boolean }) {
  const rows = data.map((d) => ({ domain: short(d.domain), Current: d.score, Target: d.target }));
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart data={rows} outerRadius="70%">
          <PolarGrid stroke="var(--border)" />
          <PolarAngleAxis dataKey="domain" tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} />
          <PolarRadiusAxis domain={[0, 5]} tickCount={6} tick={{ fontSize: 9 }} axisLine={false} />
          <Radar name="Target" dataKey="Target" stroke="var(--chart-2)" fill="var(--chart-2)" fillOpacity={0.08} strokeDasharray="4 3" />
          <Radar name="Current" dataKey="Current" stroke="var(--chart-1)" fill="var(--chart-1)" fillOpacity={0.3} />
          <Tooltip />
          {legend && <Legend wrapperStyle={{ fontSize: 11 }} />}
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}

