import { lazy, Suspense } from "react";
import type { DomainScore } from "@/domain/engine/maturity";

// The charting library is large (about 100 KB compressed). Load it only when a radar is on screen,
// so the first page paints without it. The placeholder keeps the same height: no layout shift.
const RadarChartImpl = lazy(() => import("./radar-chart"));

/** Practice radar: current score vs target per mission (0–5). */
export function MaturityRadar(props: { data: DomainScore[]; height?: number; legend?: boolean }) {
  const height = props.height ?? 280;
  return (
    <Suspense fallback={<div style={{ height }} className="w-full animate-pulse rounded-md bg-muted/40" aria-label="Loading chart" role="img" />}>
      <RadarChartImpl {...props} />
    </Suspense>
  );
}

/** Tiny inline sparkline for KPI history. */
export function Sparkline({ values, w = 80, h = 22 }: { values: number[]; w?: number; h?: number }) {
  if (values.length < 2) return null;
  const min = Math.min(...values), max = Math.max(...values), span = max - min || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - 2 - ((v - min) / span) * (h - 4)}`).join(" ");
  return <svg width={w} height={h} className="text-chart-1"><polyline points={pts} fill="none" stroke="currentColor" strokeWidth={1.5} /></svg>;
}
