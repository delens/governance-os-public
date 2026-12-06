import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { bandSummary, businessRules, dimensionScorecard, issueTrend, passRateByStakes, technicalRules, type StakesPass } from "@/domain/engine/dq";
import type { ModelState } from "@/domain/types";
import { Stat } from "./ui";
import { currencyNote, dqExposure, exposureTrend, formatMoney, hasCostEstimates, type Exposure, type ExposurePoint } from "@/domain/engine/cost";
import { StackTable } from "@/components/gov/StackTable";
import { useGov } from "@/store/model";
import { usePhoneWidth } from "@/lib/paging";

/** Money in the open model's currency (read at render; components here re-render when the model changes). */
const money = (n: number): string => formatMoney(useGov.getState().model, n);

function StakesStat({ label, p }: { label: string; p: StakesPass }) {
  return <Stat label={label} value={p.rate === null ? "—" : `${p.rate}%`} sub={p.results ? `${p.results} rule result${p.results === 1 ? "" : "s"}${p.red ? ` · ${p.red} below minimum` : " · none below minimum"}` : "No rule checks this data yet"} tone={p.rate === null ? undefined : p.red ? "bad" : p.rate >= 97 ? "good" : "warn"} />;
}

/** Data quality scorecard: pass rate by dimension against threshold, breaches and issue trend. */
export function DqScorecard({ m }: { m: ModelState }) {
  const dims = useMemo(() => dimensionScorecard(m), [m]);
  const trend = useMemo(() => issueTrend(m), [m]);
  const bands = useMemo(() => bandSummary(m), [m]);
  const stakes = useMemo(() => passRateByStakes(m), [m]);
  const exposure = useMemo(() => (hasCostEstimates(m) ? dqExposure(m) : undefined), [m]);
  const costTrend = useMemo(() => exposureTrend(m), [m]);
  const overall = dims.length ? Math.round((dims.reduce((a, d) => a + d.passRate * d.rules, 0) / dims.reduce((a, d) => a + d.rules, 0)) * 10) / 10 : 0;
  const below = dims.filter((d) => d.passRate < d.threshold).length;
  const phone = usePhoneWidth();
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="scorecard-stats">
        <Stat label="Overall pass rate" value={`${overall}%`} sub={`${businessRules(m).length} business rules · ${technicalRules(m).length} technical`} tone={overall >= 97 ? "good" : overall >= 92 ? "warn" : "bad"} />
        <Stat label="Dimensions below minimum" value={`${below} / ${dims.length}`} tone={below ? "bad" : "good"} />
        <Stat label="Rule-CDE results: green · amber · red" value={`${bands.green} · ${bands.amber} · ${bands.red}`} sub={bands.red ? `${bands.red} below minimum` : bands.amber ? `${bands.amber} below acceptable` : `${bands.onTarget} of ${bands.total} on target`} tone={bands.red ? "bad" : bands.amber ? "warn" : "good"} />
        <Stat label="Open issues (this month)" value={trend[trend.length - 1]?.open ?? 0} sub={`${trend[trend.length - 1]?.opened ?? 0} opened · ${trend[trend.length - 1]?.closed ?? 0} closed`} />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" data-testid="scorecard-stakes">
        <StakesStat label="Data in board, regulator and external reports" p={stakes.external} />
        <StakesStat label="Data for day-to-day operations" p={stakes.operational} />
      </div>
      <CostCard e={exposure} trend={costTrend} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-1"><CardTitle>Pass rate by dimension vs threshold</CardTitle></CardHeader>
          <CardContent><div className="h-64" role="img" aria-label="Bar chart of pass rate and threshold by data quality dimension">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dims} margin={{ left: -10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="dimension" tick={{ fontSize: 12 }} interval={0} angle={-20} textAnchor="end" height={50} />
                <YAxis domain={[80, 100]} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="passRate" name="Pass rate %" fill="var(--chart-1)" />
                <Bar dataKey="threshold" name="Threshold %" fill="var(--chart-2)" fillOpacity={0.5} />
              </BarChart>
            </ResponsiveContainer>
          </div></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1"><CardTitle>Issue trend (last 6 months)</CardTitle></CardHeader>
          <CardContent><div className="h-64" role="img" aria-label="Line chart of issues opened, closed and open per month">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trend} margin={{ left: -20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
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
        <CardHeader className="pb-1"><CardTitle>Scorecard by dimension</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto p-0">
          {phone ? (
            <ul className="divide-y" data-testid="scorecard-phone-list">
              {dims.map((d) => (
                <li key={d.dimension} className="flex items-baseline justify-between gap-3 px-4 py-2.5 text-sm">
                  <div className="min-w-0">
                    <div className="font-medium">{d.dimension}</div>
                    <div className="text-xs text-muted-foreground">{plural(d.rules, "rule")} · minimum {d.threshold}%{d.breaches > 0 ? <span className="text-destructive"> · {d.breaches} CDE{d.breaches === 1 ? "" : "s"} below</span> : null}</div>
                  </div>
                  <span className={cn("shrink-0 font-mono", d.passRate < d.threshold ? "font-semibold text-destructive" : "text-success")}>{d.passRate}%</span>
                </li>
              ))}
            </ul>
          ) : (
          <StackTable><TableHeader><TableRow><TableHead>Dimension</TableHead><TableHead className="text-right">Rules</TableHead><TableHead className="text-right">Pass rate</TableHead><TableHead className="text-right">Minimum</TableHead><TableHead className="text-right">CDEs below minimum</TableHead></TableRow></TableHeader>
            <TableBody>{dims.map((d) => (
              <TableRow key={d.dimension}>
                <TableCell className="font-medium">{d.dimension}</TableCell>
                <TableCell className="text-right font-mono">{d.rules}</TableCell>
                <TableCell className={cn("text-right font-mono", d.passRate < d.threshold ? "text-destructive font-semibold" : "text-success")}>{d.passRate}%</TableCell>
                <TableCell className="text-right font-mono text-muted-foreground">{d.threshold}%</TableCell>
                <TableCell className={cn("text-right font-mono", d.breaches > 0 && "text-destructive")}>{d.breaches}</TableCell>
              </TableRow>
            ))}</TableBody></StackTable>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** Estimated monthly cost of poor data quality: total, top drivers and the largest items. */
function CostCard({ e, trend }: { e: Exposure | undefined; trend: ExposurePoint[] }) {
  if (!e) return (
    <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">No cost estimates yet. Add a monthly cost of failure to a business rule or an open issue (scrap, returns, late deliveries, rework) and the scorecard shows the total exposure and what drives it.</p>
  );
  const max = e.byDriver[0]?.cost ?? 1;
  return (
    <Card data-testid="dq-exposure">
      <CardHeader className="pb-1"><CardTitle>Cost of poor data quality</CardTitle></CardHeader>
      <CardContent className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_minmax(0,1fr)]">
        <div>
          <div className="font-mono text-2xl font-semibold">{money(e.total)}</div>
          {currencyNote(useGov.getState().model) && <div className="text-xs font-medium text-warning-foreground" data-testid="currency-note">{currencyNote(useGov.getState().model)}</div>}
          <div className="text-xs text-muted-foreground">estimated per month: {plural(e.items.filter((i) => i.kind === "issue").length, "open issue")} and {plural(e.items.filter((i) => i.kind === "rule").length, "breached rule")} without an issue. A breached rule with an open issue is counted once, through the issue.</div>
        </div>
        <div className="space-y-1.5">
          <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Top cost drivers</div>
          {e.byDriver.slice(0, 5).map((d) => (
            <div key={d.driver} className="text-xs">
              <div className="flex justify-between gap-2"><span className="capitalize">{d.driver}</span><span className="font-mono">{money(d.cost)}</span></div>
              <div className="mt-0.5 h-1.5 rounded bg-muted"><div className="h-1.5 rounded bg-[var(--chart-4)]" style={{ width: `${Math.max(4, (d.cost / max) * 100)}%` }} /></div>
            </div>
          ))}
        </div>
        <div className="space-y-1">
          <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Largest items</div>
          <ol className="space-y-1 text-xs">{e.items.slice(0, 5).map((i) => (
            <li key={`${i.kind}-${i.id}`} className="flex justify-between gap-2"><span className="min-w-0 truncate" title={i.label}>{i.label}</span><span className="shrink-0 font-mono">{money(i.cost)}</span></li>
          ))}</ol>
        </div>
        {trend.length > 1 && <CostTrend points={trend} />}
      </CardContent>
    </Card>
  );
}

/** Monthly exposure at each period close, then today: bars scaled to the highest month. */
function CostTrend({ points }: { points: ExposurePoint[] }) {
  const max = Math.max(...points.map((p) => p.exposure), 1);
  const first = points[0]!.exposure;
  const now = points[points.length - 1]!.exposure;
  const delta = now - first;
  return (
    <div className="md:col-span-3" data-testid="dq-exposure-trend">
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Trend at each period close</span>
        <span className={cn("text-xs", delta < 0 ? "text-[var(--success)]" : delta > 0 ? "text-destructive" : "text-muted-foreground")}>
          {delta === 0 ? "No change" : `Monthly cost ${delta < 0 ? "down" : "up"} ${money(Math.abs(delta))} since ${points[0]!.label}`}
        </span>
      </div>
      <ol className="flex items-end gap-2" aria-label="Monthly cost of poor data quality">
        {points.map((p) => (
          <li key={`${p.month}-${p.current}`} className="flex min-w-0 flex-1 flex-col items-center gap-1 text-xs">
            <span className="font-mono">{money(p.exposure)}</span>
            <div className={cn("w-full max-w-16 rounded-t", p.current ? "bg-[var(--chart-4)]" : "bg-muted-foreground/30")} style={{ height: `${Math.max(6, (p.exposure / max) * 64)}px` }} />
            <span className="text-muted-foreground">{p.label}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
