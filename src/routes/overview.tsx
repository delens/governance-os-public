import { createFileRoute, Link } from "@tanstack/react-router";
import { ExceptionsPair } from "@/components/gov/ExceptionsPair";
import { Nis2Strip } from "@/components/gov/Nis2Strip";
import { healthTone, issuesTone, ownedTone } from "@/lib/tone";
import { answeredMissionIds, maturityFigure } from "@/domain/engine/maturity";
import { atDemoSize } from "@/domain/engine/demo-size";
import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { Weakness } from "@/domain/types";
import { Progress } from "@/components/ui/progress";
import { missionCoverage } from "@/domain/engine/knowledge";
import { cn } from "@/lib/utils";
import { BookOpen } from "lucide-react";
import { PageHeader, RagDot, SevBadge, Stat } from "@/components/gov/ui";
import { Term } from "@/components/gov/help";
import { StartHereBottom, StartHereTop } from "@/components/gov/StartHere";
import { StarterPackOffer } from "@/components/gov/StarterPackOffer";
import { StarterRolesOffer } from "@/components/gov/StarterRolesOffer";
import { ProBadge } from "@/components/gov/ProBadge";
import { aiRuleGaps, aiRulesCoverage } from "@/domain/engine/ai-rules";
import { MaturityRadar } from "@/components/gov/charts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useIsOwn, useModel } from "@/store/model";
import { missionScores, overallMaturity, questionsInPlay } from "@/domain/engine/maturity";
import { whereToStart } from "@/domain/engine/ninety-day-plan";
import { companyLabel } from "@/domain/engine/helpers";
import { useAuth } from "@/lib/cloud/session";
import { canUse, featureForPath } from "@/lib/cloud/plans";
import { maturityLevel } from "@/domain/practice";
import { issuesPastDeadline } from "@/domain/engine/day";
import { applyAllAutoFixes, findWeaknesses, healthScore } from "@/domain/engine/validation";
import { healthReadiness } from "@/domain/engine/health-readiness";
import { lastPeriod } from "@/domain/engine/periods";
import { useGov } from "@/store/model";
import { toast } from "sonner";
import type { Severity } from "@/domain/types";
import { kpiCurrent, kpiRag, pctOwned } from "@/domain/engine/metrics";
import { SCENARIOS } from "@/domain/scenarios";
import { reviewCounts } from "@/domain/engine/delivery";
import { controlTestingSummary } from "@/domain/engine/control-testing";
import { outcomeLabel, outcomeVariant } from "@/domain/engine/simulation";

export const Route = createFileRoute("/overview")({
  head: () => ({ meta: [
    { title: "Start here · Governance OS" },
    { name: "description", content: "Your starting point: what Governance OS does, your progress and the next step." },
    { property: "og:title", content: "Overview · Governance OS" },
    { property: "og:description", content: "Your starting point: what Governance OS does, your progress and the next step." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Overview,
});

function Overview() {
  const m = useModel();
  const ws = useMemo(() => findWeaknesses(m), [m]);
  const health = healthScore(ws);
  const ready = healthReadiness(m);
  const closed = lastPeriod(m);
  const delta = closed ? health - closed.health : 0;
  const trend = closed && ready.scored ? <span className="mt-0.5 block" data-testid="health-since">{delta === 0 ? "No change" : `${delta > 0 ? "Up" : "Down"} ${Math.abs(delta)}`} since {closed.label} ({closed.health})</span> : null;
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
    ? { to: "/assess" as const, label: top.action, why: `Why: “${top.title}”. ${top.situation}` }
    : crit > 0
    ? { to: "/validate" as const, label: `Resolve ${crit} critical weakness${crit > 1 ? "es" : ""}`, why: "Critical gaps block a credible quality attestation." }
    : m.runs.length === 0
      ? { to: "/simulate" as const, label: "Stress-test the model", why: "Run the five scenarios to see how the model behaves under pressure." }
      : { to: "/implement" as const, label: "Produce the blueprint", why: "The model is in good shape — circulate the operating model document." };
  const coverage = useMemo(() => missionCoverage(m), [m]);
  const avgCoverage = coverage.length ? Math.round(coverage.reduce((a, b) => a + b.coverage, 0) / coverage.length) : 0;
  const weakMissions = coverage.filter((c) => c.status === "Weak").length;
  const anyAnswered = answeredMissionIds(m).length > 0;
  const named = m.roles.filter((r) => r.holder).length;
  const vacantRoles = m.roles.length - named;
  const vacantNoBackup = m.roles.filter((r) => !r.holder && (!r.backupRoleId || !m.roles.find((x) => x.id === r.backupRoleId)?.holder)).length;
  const aiRules = m.aiRules ?? [];
  const aiDecided = aiRules.filter((r) => r.permission !== null).length;
  const aiGaps = aiRuleGaps(m).length;
  const aiCov = aiRulesCoverage(m);
  const [showAll, setShowAll] = useState(false);
  const { plan } = useAuth();
  const nextFeature = featureForPath(best.to);
  const next = nextFeature && !canUse(plan, nextFeature)
    ? { to: "/assess" as const, label: answered ? "Review your diagnostic answers" : "Answer the quick diagnostic", why: "Your plan includes the diagnostic and this overview. Designing the model, stress-tests and the blueprint are part of Pro." }
    : best;

  return (
    <div className="min-w-0 space-y-5">
      <PageHeader title="Start here" desc={`${companyLabel(m)} · where you are, and what to do next.`}
        actions={!own && <Button asChild><Link to="/try">Assess your own company</Link></Button>} />

      <StarterRolesOffer />
      <StarterPackOffer />
      <StartHereTop gap={own && answered === 0 ? null : next} fresh={own && answered === 0} />

      {own && answered === 0 ? (
        <>
        <StartingNumbers />
        <StartHereBottom fresh />
        </>
      ) : (
      <>
      <h2 className="pt-2 text-base font-semibold text-foreground">How you are doing</h2>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3" data-testid="overview-stats">
        <div className="col-span-2 sm:col-span-1 [&>*]:h-full" data-testid="overview-health"><Stat label={<Term id="health-score">Model health</Term>} value={ready.scored ? `${health}/100` : "—"} sub={<>{!ready.scored ? `Not scored yet · add ${ready.missing.join(" and ")}` : own ? `${ws.length} open` : atDemoSize(m, ws.length) ? `${ws.length} open, ${crit} critical · typical for a mid-sized manufacturer a year or two into governance` : `${ws.length} open, ${crit} critical`}{trend}{ready.scored && <ExceptionsPair m={m} className="mt-1" />}</>} tone={ready.scored ? healthTone(health) : undefined} media={<HealthRing scored={ready.scored} value={health} />} /></div>
        <Stat label={<><Term id="cde">Critical data</Term> with an owner</>} value={`${owned}%`} sub={`${m.cdes.length} critical data elements`} tone={ownedTone(owned)} />
        <Stat label={<>Open <Term id="dq-issue">data issues</Term></>} value={openDq.length} sub={`${critDq} critical`} tone={issuesTone(openDq.length, critDq)} />
        <Stat label={<Term id="mission">Mission coverage</Term>} value={anyAnswered ? `${avgCoverage}%` : "—"} sub={!anyAnswered ? "Not assessed yet" : weakMissions ? `${weakMissions} of ${coverage.length} missions weak` : "No weak mission"} tone={!anyAnswered ? undefined : avgCoverage >= 70 ? "good" : avgCoverage >= 50 ? "warn" : "bad"} />
        <Stat label="Roles with a person" value={`${named} / ${m.roles.length}`} sub={vacantRoles ? `${vacantRoles} vacant${vacantNoBackup === vacantRoles ? ", with no backup cover" : vacantNoBackup ? `, ${vacantNoBackup} with no backup cover` : ", backup in place"}` : "Every role is held"} tone={!m.roles.length ? undefined : vacantRoles === 0 ? "good" : vacantNoBackup ? "bad" : "warn"} />
        <div className="col-span-2 sm:col-span-1 [&>*]:h-full"><Stat label="AI data rules in good shape" value={aiRules.length ? `${aiCov}%` : "—"} sub={aiRules.length ? `${aiDecided} of ${aiRules.length} sources decided · ${aiGaps ? `${aiGaps} gap${aiGaps === 1 ? "" : "s"} to close` : "no gaps"}` : "No AI data rules yet"} tone={!aiRules.length ? undefined : aiCov >= 80 ? "good" : aiCov >= 50 ? "warn" : "bad"} /></div>
      </div>

      <Nis2Strip />

      <NeedsAttention />

      <Card data-testid="overview-top-gaps">
        <CardHeader className="flex flex-row items-center justify-between pb-1">
          <CardTitle>Top weaknesses</CardTitle>
          <Button asChild variant="link" size="sm" className="h-auto p-0"><Link to="/validate">All {ws.length} →<ProBadge to="/validate" /></Link></Button>
        </CardHeader>
        <CardContent>
          {ws.length ? <GapList ws={ws} /> : <p className="text-sm text-muted-foreground">No weaknesses detected.</p>}
        </CardContent>
      </Card>

      <StartHereBottom />

      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
        <p className="text-sm text-muted-foreground">
          {showAll ? "Full dashboard: maturity, mission coverage, practice against target, measures, stress-test runs and AI data rules." : "Maturity, practice against target, measures, stress-test runs and AI data rules are one click away."}
        </p>
        <Button type="button" variant="outline" size="sm" aria-expanded={showAll} aria-controls="full-dashboard" onClick={() => setShowAll((v) => !v)}>
          {showAll ? "Show less" : "Show the full dashboard"}
          <ChevronDown className={cn("h-4 w-4 transition-transform", showAll && "rotate-180")} />
        </Button>
      </div>

      {showAll && (
      <div id="full-dashboard" data-testid="full-dashboard" className="content-enter space-y-5">
      <div className="grid grid-cols-2 gap-3">
        <Stat label={<Term id="maturity">Maturity</Term>} {...maturityFigure(m, maturity, maturityLevel(maturity).name)} tone={maturity >= 3.5 ? "good" : maturity >= 2.5 ? "warn" : "bad"} />
        <Stat label="Last stress-test" value={last ? `${last.result.score}` : "—"} sub={last ? `${SCENARIOS.find((s) => s.id === last.scenarioId)?.title ?? last.scenarioId}` : "No runs yet"} tone={!last ? undefined : last.result.score >= 70 ? "good" : last.result.score >= 45 ? "warn" : "bad"} />
      </div>
      {!own && <StarterDiagnostic />}

      <MissionCoverage />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader className="pb-1"><CardTitle>Practice vs target</CardTitle></CardHeader>
          <CardContent><MaturityRadar data={missionScores(m)} height={260} legend={false} />
            <Button asChild variant="link" size="sm" className="px-0"><Link to="/assess">Open diagnostic →</Link></Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1"><CardTitle>Measures (KPIs)</CardTitle></CardHeader>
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
            <CardTitle>Recent stress-test runs</CardTitle>
            <Button asChild variant="link" size="sm" className="h-auto p-0"><Link to="/simulate">Stress-test →<ProBadge to="/simulate" /></Link></Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {m.runs.length === 0 && <p className="text-sm text-muted-foreground">No runs yet. Open Stress-test, pick a scenario, and the result is saved here.</p>}
            {[...m.runs].reverse().slice(0, 5).map((r) => {
              const sc = SCENARIOS.find((s) => s.id === r.scenarioId);
              return (
                <div key={r.id} className="flex items-center gap-2 text-sm">
                  <Badge variant="outline" className="font-mono">{sc?.code}</Badge>
                  <span className="min-w-0 flex-1 truncate">{sc?.title}</span>
                  <Badge variant={outcomeVariant(r.result)} className="text-xs">{outcomeLabel(r.result)}</Badge>
                  <span className="w-8 text-right font-mono text-xs">{r.result.score}</span>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="contents">
        <AiRulesCard />
        <Card>
          <CardHeader className="pb-1"><CardTitle>Need a hand?</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm text-muted-foreground">
            <p>Every page starts with a short box saying what it is for. Dotted words show a definition when you hover over them.</p>
            <Button asChild variant="outline" size="sm"><Link to="/glossary"><BookOpen className="h-4 w-4" />Open the glossary</Link></Button>
          </CardContent>
        </Card>
        </div>
      </div>
      </div>
      )}
      </>
      )}
    </div>
  );
}

function HealthRing({ scored, value }: { scored: boolean; value: number }) {
  const tone = healthTone(value);
  return (
    <svg aria-hidden="true" viewBox="0 0 72 72" className="h-16 w-16 sm:h-[4.5rem] sm:w-[4.5rem]">
      <circle cx="36" cy="36" r="30" fill="none" stroke="currentColor" strokeWidth="6" className="text-border" />
      {scored && <circle cx="36" cy="36" r="30" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" pathLength="100" strokeDasharray={`${Math.max(0, Math.min(100, value))} 100`} transform="rotate(-90 36 36)" className={cn(tone === "good" && "text-success", tone === "warn" && "text-warning-foreground", tone === "bad" && "text-destructive")} />}
    </svg>
  );
}

function AiRulesCard() {
  const m = useModel();
  const rules = m.aiRules ?? [];
  const gaps = aiRuleGaps(m);
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-1">
        <CardTitle>AI data rules</CardTitle>
        <Button asChild variant="link" size="sm" className="h-auto p-0"><Link to="/ai-rules">Open →<ProBadge to="/ai-rules" /></Link></Button>
      </CardHeader>
      <CardContent className="space-y-1 text-sm">
        {rules.length === 0
          ? <p className="text-muted-foreground">No rules yet. Decide which company data AI tools may use.</p>
          : <><p><span className="font-mono">{rules.filter((r) => r.permission !== null).length}</span> of {rules.length} sources have a decision. <span className="font-mono">{aiRulesCoverage(m)}%</span> are in good shape.</p>
            <p className="text-muted-foreground">{gaps.length ? `${gaps.length} gap${gaps.length > 1 ? "s" : ""} to close.` : "No gaps."}</p></>}
      </CardContent>
    </Card>
  );
}

function MissionCoverage() {
  const m = useModel();
  const scores = useMemo(() => missionCoverage(m), [m]);
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-1">
        <CardTitle>Mission coverage</CardTitle>
        <Button asChild variant="link" size="sm" className="h-auto p-0"><Link to="/missions">All missions →<ProBadge to="/missions" /></Link></Button>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {scores.map((s) => (
          <Link key={s.mission.id} to="/missions" className="rounded-lg border bg-card p-3 shadow-xs transition-[border-color,box-shadow] hover:border-primary/40 hover:shadow-card">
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
  const ready = healthReadiness(m);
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
    toast.success("Quick wins applied", { description: ready.scored ? `Model health ${health} → ${after}` : "Remaining weaknesses need a design decision." });
  };
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle>{own ? "Weak spots and quick wins" : "What the demo is showing you"}</CardTitle>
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
          {ready.scored && <div className="text-sm">Projected health: <span className="font-mono">{health}</span> → <span className="font-mono font-semibold text-success">{projected}</span></div>}
          <Button size="sm" className="mt-2" disabled={fixable === 0} onClick={run}>Apply all quick wins</Button>
        </div>
      </CardContent>
    </Card>
  );
}

const SEV_DOT: Record<Severity, string> = { critical: "bg-destructive", high: "bg-warning", medium: "bg-chart-2", low: "bg-muted-foreground" };

function GapList({ ws }: { ws: Weakness[] }) {
  const [all, setAll] = useState(false);
  const list = all ? ws : ws.slice(0, 3);
  return (
    <div>
      <ul id="gap-list">{list.map((w) => <GapRow key={w.id} w={w} />)}</ul>
      {ws.length > 3 && (
        <button type="button" aria-expanded={all} aria-controls="gap-list" onClick={() => setAll((v) => !v)}
          className="mt-2 rounded text-xs font-medium text-primary hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring print:hidden">
          {all ? "Show top 3" : `Show all ${ws.length}`}
        </button>
      )}
    </div>
  );
}

function GapRow({ w }: { w: Weakness }) {
  const [open, setOpen] = useState(false);
  const applyFix = useGov((s) => s.applyFix);
  const id = `gap-${w.id}`;
  return (
    <li className="border-b py-2 last:border-0">
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5">
        <span className={cn("h-2 w-2 rounded-full", SEV_DOT[w.severity])} title={w.severity} aria-label={`${w.severity} severity`} role="img" />
        <span className="line-clamp-2 text-sm sm:line-clamp-1">{w.title}</span>
        <span className="flex shrink-0 items-center gap-1 print:hidden">
          <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-muted-foreground" aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)}>
            Details<ChevronDown className={cn("h-3 w-3 transition-transform", open && "rotate-180")} />
          </Button>
          <Button asChild size="sm" variant="ghost" className="h-7 px-2 text-xs"><Link to={w.link.to} search={w.link.tab ? { tab: w.link.tab } : {}}>Fix</Link></Button>
        </span>
      </div>
      {open && (
        <div id={id} className="content-enter ml-[18px] mt-1.5 space-y-1 text-xs text-muted-foreground">
          <div className="flex items-center gap-2"><SevBadge s={w.severity} /><span>{w.evidence}</span></div>
          <p><span className="font-medium text-foreground">Impact:</span> {w.impact}</p>
          <p><span className="font-medium text-foreground">Fix:</span> {w.fix}</p>
          {w.autoFix && <Button size="sm" variant="outline" className="h-7 text-xs print:hidden" onClick={() => { applyFix(w.autoFix!); toast.success("Fix applied"); }}>Apply fix</Button>}
        </div>
      )}
    </li>
  );
}

/** Work waiting on someone: reviews to give, items sent back or done without evidence, controls that failed or are overdue, and issues past their deadline. */
function NeedsAttention() {
  const m = useModel();
  const c = useMemo(() => reviewCounts(m), [m]);
  const ct = useMemo(() => controlTestingSummary(m), [m]);
  const late = issuesPastDeadline(m);
  const ctl = ct.failing + ct.overdue;
  type Item = { n: number; text: string; tone: string; to: "/missions" | "/configure" | "/dq-issues"; tab?: string };
  const items = [
    c.awaiting ? { n: c.awaiting, text: `${c.awaiting === 1 ? "item is" : "items are"} awaiting review`, tone: "text-primary", to: "/missions" } : null,
    c.sentBack ? { n: c.sentBack, text: `${c.sentBack === 1 ? "item was" : "items were"} sent back by a reviewer`, tone: "text-destructive", to: "/missions" } : null,
    c.evidenceMissing ? { n: c.evidenceMissing, text: `${c.evidenceMissing === 1 ? "item is" : "items are"} marked done without evidence`, tone: "text-warning-foreground", to: "/missions" } : null,
    ctl ? { n: ctl, text: `${ctl === 1 ? "control" : "controls"} not effective or overdue for a test`, tone: "text-destructive", to: "/configure", tab: "controls" } : null,
    late ? { n: late, text: `${late === 1 ? "issue is" : "issues are"} past the deadline`, tone: "text-destructive", to: "/dq-issues" } : null,
  ].filter((x): x is Item => x !== null);
  if (!items.length) return null;
  return (
    <Card data-testid="needs-attention" variant="alert">
      <CardContent className="p-4">
        <div className="text-sm font-semibold">Needs attention</div>
        <ul className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-sm">
          {items.map((i) => <li key={i.text}><Link to={i.to} search={i.tab ? { tab: i.tab } : {}} className="rounded hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"><span className={cn("font-mono font-semibold", i.tone)}>{i.n}</span> <span className="text-muted-foreground underline decoration-dotted underline-offset-2">{i.text}</span></Link></li>)}
        </ul>
      </CardContent>
    </Card>
  );
}

/** A new own model with no answers yet: the few counts that already mean something, each with where to add more. */
function StartingNumbers() {
  const m = useModel();
  const owned = pctOwned(m);
  const named = m.roles.filter((r) => r.holder).length;
  const items: { label: string; value: string; to: "/design" | "/catalog" | "/configure"; tab?: string; hint: string }[] = [
    { label: "Roles with a named person", value: m.roles.length ? `${named} / ${m.roles.length}` : "0", to: "/design", hint: m.roles.length ? "Name the people behind the seats" : "Add the first roles" },
    { label: "Critical data elements", value: `${m.cdes.length}`, to: "/catalog", hint: m.cdes.length ? `${owned}% have an owner` : "List the data that matters most" },
    { label: "Systems", value: `${m.systems.length}`, to: "/catalog", tab: "systems", hint: m.systems.length ? "Where the critical data lives" : "Add the systems that hold it" },
    { label: "Quality rules", value: `${m.dqRules.length}`, to: "/configure", tab: "rules", hint: m.dqRules.length ? "Rules with targets" : "Agree what good data means" },
  ];
  return (
    <section aria-label="Your starting numbers" data-testid="overview-starting">
      <h2 className="pb-2 pt-2 text-base font-semibold text-foreground">Your starting numbers</h2>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        {items.map((i) => (
          <Link key={i.label} to={i.to} search={(i.tab ? { tab: i.tab } : {}) as never} className="rounded-xl border bg-card p-3.5 shadow-card transition-[border-color,box-shadow] hover:border-primary/40 hover:shadow-raised">
            <div className="text-xs text-muted-foreground">{i.label}</div>
            <div className="font-mono text-xl font-semibold">{i.value}</div>
            <div className="text-xs text-muted-foreground">{i.hint}</div>
          </Link>
        ))}
      </div>
    </section>
  );
}
