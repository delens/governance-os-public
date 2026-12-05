import { Sparkline } from "@/components/gov/charts";
import type { AssetPoint } from "@/domain/engine/periods";

const arrow = (xs: number[]) => xs.join(" → ");

/** A small trend over the closed periods and now: findings and open issues, and quality where the closes recorded it. */
export function AssetTrend({ points, testId = "asset-trend" }: { points: AssetPoint[]; testId?: string }) {
  if (points.length < 2) return <span className="text-muted-foreground">No closed period yet. Close one in the steering report to start a history.</span>;
  const load = points.map((p) => p.findings + p.openIssues);
  const q = points.filter((p) => p.quality !== undefined).map((p) => p.quality!);
  const title = points.map((p) => `${p.label}: ${p.findings} finding${p.findings === 1 ? "" : "s"}, ${p.openIssues} open issue${p.openIssues === 1 ? "" : "s"}${p.quality !== undefined ? `, quality ${p.quality}%` : ""}`).join("\n");
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs" data-testid={testId} title={title}>
      <span className="text-muted-foreground">Findings and open issues at each close, then now:</span>
      <span className="font-mono">{arrow(load)}</span>
      <Sparkline values={load} w={60} h={16} />
      {q.length >= 2 && <><span className="text-muted-foreground">· quality</span><span className="font-mono">{arrow(q.map((v) => Math.round(v)))}%</span></>}
    </span>
  );
}
