import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { Progress } from "@/components/ui/progress";
import { missionCoverage } from "@/domain/engine/knowledge";
import { cn } from "@/lib/utils";
import { ArrowRight, BookOpen, ClipboardCheck } from "lucide-react";
import { PageHeader, RagDot, SevBadge, Stat, WeaknessRow } from "@/components/gov/ui";
import { EmptyState, Term } from "@/components/gov/help";
import { StartHere } from "@/components/gov/StartHere";
import { ProBadge } from "@/components/gov/ProBadge";
import { MaturityRadar } from "@/components/gov/charts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useIsOwn, useModel } from "@/store/model";
import { missionScores, overallMaturity, questionsInPlay } from "@/domain/engine/maturity";
import { whereToStart } from "@/domain/engine/diagnostic";
import { companyLabel } from "@/domain/engine/helpers";
import { useAuth } from "@/lib/cloud/session";
import { canUse, featureForPath } from "@/lib/cloud/plans";
import { maturityLevel } from "@/domain/practice";
import { applyAllAutoFixes, findWeaknesses, healthScore } from "@/domain/engine/validation";
import { useGov } from "@/store/model";
import { toast } from "sonner";
import type { Severity } from "@/domain/types";
import { kpiCurrent, kpiRag, pctOwned } from "@/domain/engine/metrics";
import { SCENARIOS } from "@/domain/scenarios";

export const Route = createFileRoute("/overview")({
  head: () => ({ meta: [
    { title: "Start here · Governance OS" },
    { name: "description", content: "Your starting point: what Governance OS does, your progress and the next step." },
    { property: "og:title", content: "Overview · Governance OS" },
    { property: "og:description", content: "Your starting point: what Governance OS does, your progress and the next step." },
  ] }),
  component: Overview,
});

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
  const own = useIsOwn();
  const answered = questionsInPlay(m).filter((q) => m.answers[q.id] != null).length;
  const start = whereToStart(m);
  const top = start[0];
  const best = top && top.severity === "critical"
    ? { to: "/assess" as const, label: `Start with: ${top.title}`, why: top.situation }
    : crit > 0
    ? { to: "/validate" as const, label: `Resolve ${crit} critical weakness${crit > 1 ? "es" : ""}`, why: "Critical gaps block a credible quality attestation." }
    : m.runs.length === 0
      ? { to: "/simulate" as const, label: "Stress-test the model", why: "Run the five scenarios to see how the model behaves under pressure." }
      : { to: "/implement" as const, label: "Produce the blueprint", why: "The model is in good shape — circulate the operating model document." };
  const { plan } = useAuth();
  const nextFeature = featureForPath(best.to);
  const next = nextFeature && !canUse(plan, nextFeature)
    ? { to: "/assess" as const, label: answered ? "Review your diagnostic answers" : "Answer the quick diagnostic", why: "Your plan includes the diagnostic and this overview. Designing the model, stress-tests and the blueprint are part of Pro." }
    : best;

  return (
    <div className="space-y-5">
      <PageHeader title="Start here" desc={`${companyLabel(m)} · where you are, and what to do next.`} />

      <StartHere />

      {own && answered === 0 ? (
        <EmptyState
          title="Your dashboard fills in after the diagnostic"
          body="Answer a few short situations about how things work today. Scores, weak spots and a plan appear here as you go."
          action={<Button asChild size="lg"><Link to="/assess"><ClipboardCheck className="h-4 w-4" />Start the diagnostic</Link></Button>}
          hint="Takes about ten minutes. Nothing is right or wrong."
        />
      ) : (
      <>
      <h2 className="pt-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">How you are doing</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label={<Term id="maturity">Maturity</Term>} value={`${maturity} / 5`} sub={maturityLevel(maturity).name} tone={maturity >= 3.5 ? "good" : maturity >= 2.5 ? "warn" : "bad"} />
        <Stat label={<Term id="health-score">Model health</Term>} value={`${health}`} sub={`${ws.length} open${own ? "" : " · the demo starts with typical gaps so you can practise fixing them"}`} tone={health >= 75 ? "good" : health >= 50 ? "warn" : "bad"} />
        <Stat label={<><Term id="cde">CDEs</Term> with owner</>} value={`${owned}%`} sub={`${m.cdes.length} critical data elements`} tone={owned === 100 ? "good" : owned >= 85 ? "warn" : "bad"} />
        <Stat label={<>Open <Term id="dq-issue">data issues</Term></>} value={openDq.length} sub={`${critDq} critical`} tone={critDq ? "bad" : openDq.length ? "warn" : "good"} />
        <Stat label="Last simulation" value={last ? `${last.result.score}` : "—"} sub={last ? `${SCENARIOS.find((s) => s.id === last.scenarioId)?.title ?? last.scenarioId}` : "No runs yet"} tone={!last ? undefined : last.result.score >= 70 ? "good" : last.result.score >= 45 ? "warn" : "bad"} />
      </div>

      {!own && <StarterDiagnostic />}

      <Card className="border-primary/40 bg-primary/5 shadow-sm">
        <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="min-w-0 max-w-2xl">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-primary">Biggest gap to close</div>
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
            <Button asChild variant="link" size="sm" className="h-auto p-0"><Link to="/validate">All {ws.length} →<ProBadge to="/validate" /></Link></Button>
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
            {m.kpis.length === 0 && <p className="text-sm text-muted-foreground">No measures added yet. Add one in Controls & KPIs<ProBadge to="/configure" /> to track whether governance is working.</p>}
            {m.kpis.slice(0, 6).map((k) => (
              <div key={k.id} className="flex items-center gap-2 text-sm">
                <RagDot rag={kpiRag(m, k)} />
                <span className="min-w-0 flex-1 truncate">{k.name}</span>
                <span className="font-mono text-xs">{kpiCurrent(m, k)}{k.unit === "%" ? "%" : ` ${k.unit}`}</span>
                <span className="font-mono text-xs text-muted-foreground">/ {k.target}</span>
              </div>
            ))}
            {m.kpis.length > 6 && <Button asChild variant="link" size="sm" className="h-auto px-0"><Link to="/configure" search={{ tab: "kpis" }}>All measures →<ProBadge to="/configure" /></Link></Button>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-1">
            <CardTitle className="text-sm">Recent simulation runs</CardTitle>
            <Button asChild variant="link" size="sm" className="h-auto p-0"><Link to="/simulate">Simulate →<ProBadge to="/simulate" /></Link></Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {m.runs.length === 0 && <p className="text-sm text-muted-foreground">No runs yet. Try one of five pressure scenarios and see where the model breaks.</p>}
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
          <CardHeader className="pb-1"><CardTitle className="text-sm">Need a hand?</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm text-muted-foreground">
            <p>Every page starts with a short box saying what it is for. Dotted words show a definition when you hover over them.</p>
            <Button asChild variant="outline" size="sm"><Link to="/glossary"><BookOpen className="h-4 w-4" />Open the glossary</Link></Button>
          </CardContent>
        </Card>
      </div>
      </>
      )}
    </div>
  );
}

function MissionCoverage() {
  const m = useModel();
  const scores = useMemo(() => missionCoverage(m), [m]);
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-1">
        <CardTitle className="text-sm">Mission coverage</CardTitle>
        <Button asChild variant="link" size="sm" className="h-auto p-0"><Link to="/missions">All missions →<ProBadge to="/missions" /></Link></Button>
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
  const own = useIsOwn();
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
        <CardTitle className="text-sm">{own ? "Weak spots and quick wins" : "What the demo is showing you"}</CardTitle>
        <p className="text-xs text-muted-foreground">{own ? "These are the gaps the checks found in your model so far. Fix them to see the score move." : "Halvard is seeded with typical gaps, so a low starting health score is expected. Fix them to see the score move."}</p>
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
