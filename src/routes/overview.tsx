import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Progress } from "@/components/ui/progress";
import { missionCoverage } from "@/domain/engine/knowledge";
import { cn } from "@/lib/utils";
import { ArrowRight, X, ClipboardCheck, FileText, Network, PlayCircle, Settings2, ShieldCheck } from "lucide-react";
import { PageHeader, RagDot, SevBadge, Stat, WeaknessRow } from "@/components/gov/ui";
import { MaturityRadar } from "@/components/gov/charts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useModel } from "@/store/model";
import { missionScores, overallMaturity } from "@/domain/engine/maturity";
import { whereToStart } from "@/domain/engine/diagnostic";
import { maturityLevel } from "@/domain/practice";
import { applyAllAutoFixes, findWeaknesses, healthScore } from "@/domain/engine/validation";
import { useGov } from "@/store/model";
import { toast } from "sonner";
import type { Severity } from "@/domain/types";
import { kpiCurrent, kpiRag, pctOwned } from "@/domain/engine/metrics";
import { SCENARIOS } from "@/domain/scenarios";

export const Route = createFileRoute("/overview")({
  head: () => ({ meta: [
    { title: "Overview · Governance OS" },
    { name: "description", content: "Overview for the Halvard Group governance operating model." },
    { property: "og:title", content: "Overview · Governance OS" },
    { property: "og:description", content: "Overview for the Halvard Group governance operating model." },
  ] }),
  component: Overview,
});

const STEPS = [
  { to: "/assess", title: "Diagnose", desc: "Walk through real situations", icon: ClipboardCheck },
  { to: "/design", title: "Operating model", desc: "Bodies, roles, rights", icon: Network },
  { to: "/configure", title: "Controls & KPIs", desc: "Workflows, rules, measures", icon: Settings2 },
  { to: "/simulate", title: "Stress-test", desc: "Five pressure scenarios", icon: PlayCircle },
  { to: "/validate", title: "Review", desc: "Weaknesses and health", icon: ShieldCheck },
  { to: "/implement", title: "Blueprint", desc: "The circulating document", icon: FileText },
] as const;

function Overview() {
  const m = useModel();
  const ws = useMemo(() => findWeaknesses(m), [m]);
  const health = healthScore(ws);
  const maturity = overallMaturity(m);
  const owned = pctOwned(m);
  const openDq = m.dqIssues.filter((i) => i.stage !== "Closed");
  const critDq = openDq.filter((i) => i.severity === "critical").length;
  const last = m.runs[m.runs.length - 1];
  const crit = ws.filter((w) => w.severity === "critical").length;
  const start = whereToStart(m);
  const top = start[0];
  const next = top && top.severity === "critical"
    ? { to: "/assess" as const, label: `Start with: ${top.title}`, why: top.situation }
    : crit > 0
    ? { to: "/validate" as const, label: `Resolve ${crit} critical weakness${crit > 1 ? "es" : ""}`, why: "Critical gaps block a credible quality attestation." }
    : m.runs.length === 0
      ? { to: "/simulate" as const, label: "Stress-test the model", why: "Run the five scenarios to see how the model behaves under pressure." }
      : { to: "/implement" as const, label: "Produce the blueprint", why: "The model is in good shape — circulate the operating model document." };

  return (
    <div className="space-y-5">
      <PageHeader title="Overview" desc="How Halvard Group's operating model is doing, what to do next, and how far each mission has got." />

      <GettingStarted />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Current practice" value={`${maturity} / 5`} sub={maturityLevel(maturity).name} tone={maturity >= 3.5 ? "good" : maturity >= 2.5 ? "warn" : "bad"} />
        <Stat label="Model health" value={`${health}`} sub={`${ws.length} open · the demo starts with typical gaps so you can practise fixing them`} tone={health >= 75 ? "good" : health >= 50 ? "warn" : "bad"} />
        <Stat label="CDEs with owner" value={`${owned}%`} sub={`${m.cdes.length} critical data elements`} tone={owned === 100 ? "good" : owned >= 85 ? "warn" : "bad"} />
        <Stat label="Open DQ issues" value={openDq.length} sub={`${critDq} critical`} tone={critDq ? "bad" : openDq.length ? "warn" : "good"} />
        <Stat label="Last simulation" value={last ? `${last.result.score}` : "—"} sub={last ? `${SCENARIOS.find((s) => s.id === last.scenarioId)?.title ?? last.scenarioId}` : "No runs yet"} tone={!last ? undefined : last.result.score >= 70 ? "good" : last.result.score >= 45 ? "warn" : "bad"} />
      </div>

      <StarterDiagnostic />

      <Card className="border-primary/40 bg-primary/5 shadow-sm">
        <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="min-w-0 max-w-2xl">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-primary">Next best action</div>
            <div className="mt-1 text-lg font-semibold leading-snug">{next.label}</div>
            <div className="mt-1 text-sm text-muted-foreground">{next.why}</div>
          </div>
          <Button asChild size="lg"><Link to={next.to}>Go <ArrowRight className="h-4 w-4" /></Link></Button>
        </CardContent>
      </Card>

      <MissionCoverage />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader className="pb-1"><CardTitle className="text-sm">Practice vs target</CardTitle></CardHeader>
          <CardContent><MaturityRadar data={missionScores(m)} height={260} legend={false} />
            <Button asChild variant="link" size="sm" className="px-0"><Link to="/assess">Open diagnostic →</Link></Button>
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between pb-1">
            <CardTitle className="text-sm">Top weaknesses</CardTitle>
            <Button asChild variant="link" size="sm" className="h-auto p-0"><Link to="/validate">All {ws.length} →</Link></Button>
          </CardHeader>
          <CardContent>
            {ws.length ? ws.slice(0, 5).map((w) => <WeaknessRow key={w.id} w={w} />) : <p className="text-sm text-muted-foreground">No weaknesses detected.</p>}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader className="pb-1"><CardTitle className="text-sm">KPIs</CardTitle></CardHeader>
          <CardContent className="space-y-1.5">
            {m.kpis.slice(0, 6).map((k) => (
              <div key={k.id} className="flex items-center gap-2 text-sm">
                <RagDot rag={kpiRag(m, k)} />
                <span className="min-w-0 flex-1 truncate">{k.name}</span>
                <span className="font-mono text-xs">{kpiCurrent(m, k)}{k.unit === "%" ? "%" : ` ${k.unit}`}</span>
                <span className="font-mono text-xs text-muted-foreground">/ {k.target}</span>
              </div>
            ))}
            {m.kpis.length > 6 && <Button asChild variant="link" size="sm" className="h-auto px-0"><Link to="/configure" search={{ tab: "kpis" }}>All measures →</Link></Button>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-1">
            <CardTitle className="text-sm">Recent simulation runs</CardTitle>
            <Button asChild variant="link" size="sm" className="h-auto p-0"><Link to="/simulate">Simulate →</Link></Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {m.runs.length === 0 && <p className="text-sm text-muted-foreground">No runs yet. Stress-test the model against 5 compliance and audit scenarios.</p>}
            {[...m.runs].reverse().slice(0, 5).map((r) => {
              const sc = SCENARIOS.find((s) => s.id === r.scenarioId);
              return (
                <div key={r.id} className="flex items-center gap-2 text-sm">
                  <Badge variant="outline" className="font-mono">{sc?.code}</Badge>
                  <span className="min-w-0 flex-1 truncate">{sc?.title}</span>
                  <Badge variant={r.result.outcome === "Resolved" ? "secondary" : "destructive"} className="text-[10px]">{r.result.outcome}</Badge>
                  <span className="w-8 text-right font-mono text-xs">{r.result.score}</span>
                </div>
              );
            })}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1"><CardTitle className="text-sm">How to use the model</CardTitle></CardHeader>
          <CardContent className="space-y-1">
            {STEPS.map((s) => (
              <Link key={s.to} to={s.to} className="flex items-center gap-3 rounded-md p-1.5 hover:bg-muted">
                <span className="flex h-7 w-7 items-center justify-center rounded bg-primary/10 text-primary"><s.icon className="h-4 w-4" /></span>
                <span className="min-w-0 flex-1"><span className="text-sm font-medium">{s.title}</span><span className="block truncate text-xs text-muted-foreground">{s.desc}</span></span>
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

const TOUR_KEY = "govos-tour-dismissed";
const TOUR = [
  { to: "/assess", title: "Run the diagnostic", desc: "Ten or eighteen situations, with answers written as real behaviours." },
  { to: "/missions", title: "Review the missions", desc: "Six outcomes the operating model has to deliver, with practices and outputs." },
  { to: "/design", title: "Design the operating model", desc: "Organisation model, bodies, roles, RACI and decision rights." },
  { to: "/catalog", title: "Curate the catalogue", desc: "Move terms through review; check how critical data flows to reports." },
  { to: "/simulate", title: "Stress-test", desc: "Run scenarios to find bottlenecks and accountability gaps." },
  { to: "/roadmap", title: "Publish the plan", desc: "A 90-day plan, the twelve-month roadmap, and the blueprint." },
] as const;

function GettingStarted() {
  const [hidden, setHidden] = useState(true);
  useEffect(() => { setHidden(localStorage.getItem(TOUR_KEY) === "1"); }, []);
  if (hidden) return null;
  return (
    <Card className="border-dashed">
      <CardHeader className="flex flex-row items-start justify-between pb-2">
        <div><CardTitle className="text-sm">Getting started</CardTitle><p className="text-xs text-muted-foreground">A short path from the diagnostic to a circulating blueprint. The Halvard Group demo is pre-filled so you can explore first.</p></div>
        <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Dismiss getting started guide" onClick={() => { localStorage.setItem(TOUR_KEY, "1"); setHidden(true); }}><X className="h-4 w-4" /></Button>
      </CardHeader>
      <CardContent><ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {TOUR.map((t, i) => (
          <li key={t.to}><Link to={t.to} className="flex h-full gap-2 rounded-md border p-2 hover:bg-muted">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">{i + 1}</span>
            <span><span className="block text-sm font-medium">{t.title}</span><span className="block text-xs text-muted-foreground">{t.desc}</span></span>
          </Link></li>
        ))}
      </ol></CardContent>
    </Card>
  );
}

function MissionCoverage() {
  const m = useModel();
  const scores = useMemo(() => missionCoverage(m), [m]);
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-1">
        <CardTitle className="text-sm">Mission coverage</CardTitle>
        <Button asChild variant="link" size="sm" className="h-auto p-0"><Link to="/missions">All missions →</Link></Button>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {scores.map((s) => (
          <Link key={s.mission.id} to="/missions" className="rounded-lg border p-3 hover:border-primary/50">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium">{s.mission.name}</span>
              <span className="font-mono text-sm font-semibold">{s.coverage}%</span>
            </div>
            <Progress value={s.coverage} className={cn("mt-2 h-2", s.status === "Weak" && "[&>div]:bg-destructive", s.status === "Developing" && "[&>div]:bg-warning")} aria-label={`${s.mission.name} coverage`} />
            <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">{s.mission.promise}</p>
          </Link>
        ))}
      </CardContent>
    </Card>
  );
}

const SEVS: Severity[] = ["critical", "high", "medium", "low"];

function StarterDiagnostic() {
  const m = useModel();
  const applyAll = useGov((s) => s.applyAllFixes);
  const ws = useMemo(() => findWeaknesses(m), [m]);
  const health = healthScore(ws);
  const fixable = ws.filter((w) => w.autoFix).length;
  const projected = useMemo(() => healthScore(findWeaknesses(applyAllAutoFixes(m))), [m]);
  const cats = useMemo(() => {
    const c = new Map<string, number>();
    for (const w of ws) c.set(w.category, (c.get(w.category) ?? 0) + 1);
    return [...c.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  }, [ws]);
  const run = () => {
    applyAll();
    const after = healthScore(findWeaknesses(useGov.getState().model));
    toast.success("Quick wins applied", { description: `Model health ${health} → ${after}` });
  };
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">What the demo is showing you</CardTitle>
        <p className="text-xs text-muted-foreground">Halvard is seeded with typical gaps, so a low starting health score is expected. Fix them to see the score move.</p>
      </CardHeader>
      <CardContent className="grid gap-4 md:grid-cols-3">
        <div>
          <div className="mb-1.5 text-xs font-medium text-muted-foreground">Open weaknesses by severity</div>
          <div className="space-y-1">
            {SEVS.map((s) => (
              <div key={s} className="flex items-center justify-between text-sm"><SevBadge s={s} /><span className="font-mono">{ws.filter((w) => w.severity === s).length}</span></div>
            ))}
          </div>
        </div>
        <div>
          <div className="mb-1.5 text-xs font-medium text-muted-foreground">Top categories</div>
          <div className="space-y-1">
            {cats.map(([c, n]) => (
              <div key={c} className="flex items-center justify-between text-sm"><span className="truncate">{c}</span><span className="font-mono">{n}</span></div>
            ))}
          </div>
        </div>
        <div className="rounded-md border bg-muted/40 p-3">
          <div className="text-xs font-medium text-muted-foreground">Quick wins</div>
          <div className="mt-1 text-sm"><span className="font-mono font-semibold">{fixable}</span> weaknesses have a one-click fix</div>
          <div className="text-sm">Projected health: <span className="font-mono">{health}</span> → <span className="font-mono font-semibold text-success">{projected}</span></div>
          <Button size="sm" className="mt-2" disabled={fixable === 0} onClick={run}>Apply all quick wins</Button>
        </div>
      </CardContent>
    </Card>
  );
}
