import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { bandSummary, businessRules, dimensionScorecard, issueTrend, technicalRules } from "@/domain/engine/dq";
import type { ModelState } from "@/domain/types";
import { Stat } from "./ui";
import { dqExposure, formatEur, hasCostEstimates, type Exposure } from "@/domain/engine/cost";

/** Data quality scorecard: pass rate by dimension against threshold, breaches and issue trend. */
export function DqScorecard({ m }: { m: ModelState }) {
  const dims = useMemo(() => dimensionScorecard(m), [m]);
  const trend = useMemo(() => issueTrend(m), [m]);
  const bands = useMemo(() => bandSummary(m), [m]);
  const exposure = useMemo(() => (hasCostEstimates(m) ? dqExposure(m) : undefined), [m]);
  const overall = dims.length ? Math.round((dims.reduce((a, d) => a + d.passRate * d.rules, 0) / dims.reduce((a, d) => a + d.rules, 0)) * 10) / 10 : 0;
  const below = dims.filter((d) => d.passRate < d.threshold).length;
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Overall pass rate" value={`${overall}%`} sub={`${businessRules(m).length} business rules · ${technicalRules(m).length} technical`} tone={overall >= 97 ? "good" : overall >= 92 ? "warn" : "bad"} />
        <Stat label="Dimensions below minimum" value={`${below} / ${dims.length}`} tone={below ? "bad" : "good"} />
        <Stat label="Rule-CDE results: green · amber · red" value={`${bands.green} · ${bands.amber} · ${bands.red}`} sub={bands.red ? `${bands.red} below minimum` : bands.amber ? `${bands.amber} below acceptable` : `${bands.onTarget} of ${bands.total} on target`} tone={bands.red ? "bad" : bands.amber ? "warn" : "good"} />
        <Stat label="Open issues (this month)" value={trend[trend.length - 1]?.open ?? 0} sub={`${trend[trend.length - 1]?.opened ?? 0} opened · ${trend[trend.length - 1]?.closed ?? 0} closed`} />
      </div>
      <CostCard e={exposure} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-1"><CardTitle className="text-sm">Pass rate by dimension vs threshold</CardTitle></CardHeader>
          <CardContent><div className="h-64" role="img" aria-label="Bar chart of pass rate and threshold by data quality dimension">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dims} margin={{ left: -10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="dimension" tick={{ fontSize: 10 }} interval={0} angle={-20} textAnchor="end" height={50} />
                <YAxis domain={[80, 100]} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="passRate" name="Pass rate %" fill="var(--chart-1)" />
                <Bar dataKey="threshold" name="Threshold %" fill="var(--chart-2)" fillOpacity={0.5} />
              </BarChart>
            </ResponsiveContainer>
          </div></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1"><CardTitle className="text-sm">Issue trend (last 6 months)</CardTitle></CardHeader>
          <CardContent><div className="h-64" role="img" aria-label="Line chart of issues opened, closed and open per month">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trend} margin={{ left: -20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="month" tick={{ fontSize: 10 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <ReferenceLine y={0} stroke="var(--border)" />
                <Line dataKey="open" name="Open at month end" stroke="var(--chart-1)" strokeWidth={2} />
                <Line dataKey="opened" name="Opened" stroke="var(--chart-4)" />
                <Line dataKey="closed" name="Closed" stroke="var(--chart-2)" />
              </LineChart>
            </ResponsiveContainer>
          </div></CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader className="pb-1"><CardTitle className="text-sm">Scorecard by dimension</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <Table><TableHeader><TableRow><TableHead>Dimension</TableHead><TableHead className="text-right">Rules</TableHead><TableHead className="text-right">Pass rate</TableHead><TableHead className="text-right">Minimum</TableHead><TableHead className="text-right">CDEs below minimum</TableHead></TableRow></TableHeader>
            <TableBody>{dims.map((d) => (
              <TableRow key={d.dimension}>
                <TableCell className="font-medium">{d.dimension}</TableCell>
                <TableCell className="text-right font-mono">{d.rules}</TableCell>
                <TableCell className={cn("text-right font-mono", d.passRate < d.threshold ? "text-destructive font-semibold" : "text-success")}>{d.passRate}%</TableCell>
                <TableCell className="text-right font-mono text-muted-foreground">{d.threshold}%</TableCell>
                <TableCell className={cn("text-right font-mono", d.breaches > 0 && "text-destructive")}>{d.breaches}</TableCell>
              </TableRow>
            ))}</TableBody></Table>
        </CardContent>
      </Card>
    </div>
  );
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** Estimated monthly cost of poor data quality: total, top drivers and the largest items. */
function CostCard({ e }: { e: Exposure | undefined }) {
  if (!e) return (
    <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">No cost estimates yet. Add a monthly cost of failure to a business rule or an open issue (scrap, returns, late deliveries, rework) and the scorecard shows the total exposure and what drives it.</p>
  );
  const max = e.byDriver[0]?.cost ?? 1;
  return (
    <Card data-testid="dq-exposure">
      <CardHeader className="pb-1"><CardTitle className="text-sm">Cost of poor data quality</CardTitle></CardHeader>
      <CardContent className="grid gap-4 md:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_minmax(0,1fr)]">
        <div>
          <div className="font-mono text-2xl font-semibold">{formatEur(e.total)}</div>
          <div className="text-xs text-muted-foreground">estimated per month: {plural(e.items.filter((i) => i.kind === "issue").length, "open issue")} and {plural(e.items.filter((i) => i.kind === "rule").length, "breached rule")} without an issue. A breached rule with an open issue is counted once, through the issue.</div>
        </div>
        <div className="space-y-1.5">
          <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Top cost drivers</div>
          {e.byDriver.slice(0, 5).map((d) => (
            <div key={d.driver} className="text-xs">
              <div className="flex justify-between gap-2"><span className="capitalize">{d.driver}</span><span className="font-mono">{formatEur(d.cost)}</span></div>
              <div className="mt-0.5 h-1.5 rounded bg-muted"><div className="h-1.5 rounded bg-[var(--chart-4)]" style={{ width: `${Math.max(4, (d.cost / max) * 100)}%` }} /></div>
            </div>
          ))}
        </div>
        <div className="space-y-1">
          <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Largest items</div>
          <ol className="space-y-1 text-xs">{e.items.slice(0, 5).map((i) => (
            <li key={`${i.kind}-${i.id}`} className="flex justify-between gap-2"><span className="min-w-0 truncate" title={i.label}>{i.label}</span><span className="shrink-0 font-mono">{formatEur(i.cost)}</span></li>
          ))}</ol>
        </div>
      </CardContent>
    </Card>
  );
}
