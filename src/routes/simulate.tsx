import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertOctagon, ArrowUpRight, CheckCircle2, Clock, FastForward, GitBranch, Info, Pause, Play, PlayCircle, RotateCcw, SkipForward, TriangleAlert } from "lucide-react";
import { PageHeader, WeaknessRow } from "@/components/gov/ui";
import { EmptyState } from "@/components/gov/help";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { useGov, useIsOwn, useModel } from "@/store/model";
import { SCENARIOS } from "@/domain/scenarios";
import { comparisonBaseline, defaultChoices, outcomeLabel, outcomeVariant, simulate } from "@/domain/engine/simulation";
import type { RiskLevel, SimEventKind, SimulationRun } from "@/domain/types";
import { toast } from "sonner";
import { StackTable } from "@/components/gov/StackTable";
import { fmtDayTime } from "@/lib/dates";

export const Route = createFileRoute("/simulate")({
  head: () => ({ meta: [
    { title: "Stress-test · Governance OS" },
    { name: "description", content: "Stress-test the Halvard Group governance model against compliance and audit scenarios." },
    { property: "og:title", content: "Stress-test · Governance OS" },
    { property: "og:description", content: "Stress-test the Halvard Group governance model against compliance and audit scenarios." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Simulate,
});

const KIND: Record<SimEventKind, { icon: typeof Info; cls: string }> = {
  info: { icon: Info, cls: "text-muted-foreground" },
  delay: { icon: Clock, cls: "text-warning-foreground" },
  bottleneck: { icon: TriangleAlert, cls: "text-warning-foreground" },
  escalation: { icon: ArrowUpRight, cls: "text-chart-1" },
  decision: { icon: GitBranch, cls: "text-primary" },
  resolved: { icon: CheckCircle2, cls: "text-success" },
  failure: { icon: AlertOctagon, cls: "text-destructive" },
};
const RISK_CLS: Record<RiskLevel, string> = { Low: "bg-success text-white", Medium: "bg-warning text-warning-foreground", High: "bg-destructive/80 text-white", Critical: "bg-destructive text-destructive-foreground" };
const DIFF_CLS = { Medium: "secondary", Hard: "outline", Severe: "destructive" } as const;

function Simulate() {
  const m = useModel();
  const addRun = useGov((s) => s.addRun);
  const own = useIsOwn();
  const [scId, setScId] = useState(SCENARIOS[0]!.id);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [revealed, setRevealed] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [token, setToken] = useState(0);
  const saved = useRef(-1);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [replay, setReplay] = useState<SimulationRun | null>(null);
  const replayRef = useRef<HTMLDivElement>(null);
  const scenariosRef = useRef<HTMLDivElement>(null);
  const openReplay = (r: SimulationRun) => { setReplay(r); setTimeout(() => replayRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50); };
  const sc = SCENARIOS.find((s) => s.id === scId)!;
  const started = revealed > 0;
  const result = useMemo(() => simulate(m, sc, choices), [m, sc, choices]);
  const atEnd = started && revealed >= result.events.length;
  const pending = atEnd ? result.pendingDecision : undefined;
  const complete = atEnd && !result.pendingDecision;

  useEffect(() => {
    if (!playing || !started) return;
    if (atEnd) { setPlaying(false); return; }
    const t = setTimeout(() => setRevealed((r) => r + 1), 650);
    return () => clearTimeout(t);
  }, [playing, started, atEnd, revealed]);

  useEffect(() => {
    if (complete && saved.current !== token) {
      saved.current = token;
      setSavedId(addRun({ scenarioId: sc.id, choices, result }));
    }
  }, [complete, token, sc.id, choices, result, addRun]);

  const start = (id = scId) => { setScId(id); setChoices({}); setRevealed(1); setPlaying(true); setToken((t) => t + 1); };
  const choose = (dpId: string, optId: string) => { setChoices((c) => ({ ...c, [dpId]: optId })); setPlaying(true); };
  const runAll = () => {
    for (const s of SCENARIOS) { const ch = defaultChoices(s); addRun({ scenarioId: s.id, choices: ch, result: simulate(m, s, ch) }); }
    toast.success("All 5 scenarios run with default decisions", { description: "See run history below and weaknesses in Review." });
  };

  // Compare only the run just saved with an earlier run that took the same decisions.
  const current = complete ? m.runs.find((r) => r.id === savedId && r.scenarioId === sc.id) : undefined;
  const prev = comparisonBaseline(m.runs, current?.id);

  return (
    <div className="space-y-5">
      <PageHeader title="Stress-test" desc="A run plays a pressure situation against your current roles, workflows and decision rights, then scores where the model holds and where it breaks."
        actions={<Button variant="outline" onClick={runAll}><FastForward className="h-4 w-4" />Run all scenarios</Button>} />
      <p className="text-sm leading-relaxed text-muted-foreground" data-testid="simulate-note">{own
        ? "The scenarios use example data from a typical manufacturer, such as Net Revenue or Unit Price. In your own model they test your roles, workflows and decision rights; a run is scored late when it closes after the deadline. Results are saved in history."
        : "A run is scored late when it closes after the scenario deadline. Results are saved in history so you can open them again."}</p>

      <div ref={scenariosRef} className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
        {SCENARIOS.map((s) => {
          const last = [...m.runs].reverse().find((r) => r.scenarioId === s.id);
          return (
            <Card key={s.id} className={cn("cursor-pointer transition-shadow hover:shadow-md", s.id === scId && "ring-2 ring-primary")} onClick={() => { if (s.id !== scId) { setScId(s.id); setRevealed(0); setChoices({}); setPlaying(false); } }}>
              <CardContent className="flex h-full flex-col gap-2 p-3">
                <div className="flex items-center gap-2"><Badge variant="outline" className="font-mono">{s.code}</Badge><Badge variant={DIFF_CLS[s.difficulty]} className="text-xs">{s.difficulty}</Badge><span className="ml-auto font-mono text-xs text-muted-foreground">{s.deadlineHours}h</span></div>
                <button type="button" className="text-left text-sm font-semibold leading-snug hover:underline focus-visible:underline focus-visible:outline-none" aria-pressed={s.id === scId} onClick={(e) => { e.stopPropagation(); if (s.id !== scId) { setScId(s.id); setRevealed(0); setChoices({}); setPlaying(false); } }}>{s.title}</button>
                <div className="line-clamp-3 text-xs text-muted-foreground">{s.description}</div>
                <div className="mt-auto text-xs text-muted-foreground">{s.regulatory}</div>
                <div className="flex items-center justify-between">
                  {last ? <span className="text-xs">Last: <span className="font-mono font-semibold">{last.result.score}</span></span> : <span className="text-xs text-muted-foreground">Not run</span>}
                  <Button size="sm" className="h-7" onClick={(e) => { e.stopPropagation(); start(s.id); }}><Play className="h-3 w-3" />Run</Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-2">
            <div>
              <CardTitle>Scenario {sc.code}: {sc.title}</CardTitle>
              <div className="text-xs text-muted-foreground">Trigger: {sc.trigger}</div>
            </div>
            <div className="flex gap-1.5">
              {!started ? <Button size="sm" onClick={() => start()}><PlayCircle className="h-4 w-4" />Run scenario</Button> : <>
                <Button size="sm" variant="outline" disabled={atEnd} onClick={() => { setPlaying(false); setRevealed((r) => r + 1); }}><SkipForward className="h-4 w-4" />Next</Button>
                <Button size="sm" variant="outline" disabled={atEnd} onClick={() => setPlaying((p) => !p)}>{playing ? <><Pause className="h-4 w-4" />Pause</> : <><Play className="h-4 w-4" />Auto-play</>}</Button>
                <Button size="sm" variant="outline" onClick={() => start()}><RotateCcw className="h-4 w-4" />Restart</Button>
              </>}
            </div>
          </CardHeader>
          <CardContent>
            {!started && <p className="py-8 text-center text-sm text-muted-foreground">{sc.description}<br />Press <span className="font-medium">Run scenario</span> to play it against the current model (v{m.version}).</p>}
            <ol className="relative space-y-2 border-l pl-5">
              {result.events.slice(0, revealed).map((e, i) => {
                const K = KIND[e.kind];
                return (
                  <li key={i} className="animate-in fade-in slide-in-from-left-1">
                    <span className={cn("absolute -left-[9px] flex h-4 w-4 items-center justify-center rounded-full bg-background", K.cls)}><K.icon className="h-3.5 w-3.5" /></span>
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <span className="font-mono text-xs text-muted-foreground">T+{Math.round(e.t)}h</span>
                      <span className="text-xs font-semibold">{e.actor}</span>
                    </div>
                    <div className={cn("text-sm", (e.kind === "failure" || e.kind === "bottleneck") && K.cls)}>{e.action}</div>
                  </li>
                );
              })}
            </ol>
            {pending && (
              <div className="mt-4 rounded-lg border-2 border-primary/40 bg-primary/5 p-3">
                <div className="mb-2 flex items-center gap-2 text-sm font-semibold"><GitBranch className="h-4 w-4 text-primary" />Decision: {pending.prompt}</div>
                <div className="grid gap-2 md:grid-cols-3">
                  {pending.options.map((o) => (
                    <button key={o.id} type="button" onClick={() => choose(pending.id, o.id)} className="rounded-md border bg-background p-2.5 text-left text-sm hover:border-primary hover:bg-primary/5">
                      <div className="font-medium">{o.label}</div>
                      <div className="mt-0.5 text-xs text-muted-foreground">{o.note}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-2"><CardTitle>Outcome</CardTitle></CardHeader>
            <CardContent>
              {!complete ? <p className="text-sm text-muted-foreground">{started ? "Stress-test in progress…" : "Run the scenario to see the outcome."}</p> : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Badge variant={outcomeVariant(result)}>{outcomeLabel(result)}</Badge>
                    <div className="text-right"><div className="text-xs text-muted-foreground">Score</div><div className={cn("font-mono text-3xl font-semibold", result.score >= 70 ? "text-success" : result.score >= 45 ? "text-warning-foreground" : "text-destructive")}>{result.score}</div></div>
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between text-xs"><span>Time to resolution</span><span className={cn("font-mono", result.totalHours > result.deadlineHours && "text-destructive")}>{result.totalHours}h / {result.deadlineHours}h</span></div>
                    <Progress value={Math.min(100, (result.totalHours / result.deadlineHours) * 100)} className={cn(result.totalHours > result.deadlineHours && "[&>div]:bg-destructive")} />
                  </div>
                  <div className="flex items-center justify-between text-sm"><span>Compliance risk</span><span className={cn("rounded px-2 py-0.5 text-xs font-semibold", RISK_CLS[result.regulatoryRisk])}>{result.regulatoryRisk}</span></div>
                  <div>
                    <div className="mb-1 flex justify-between text-xs"><span>Accountability clarity</span><span className="font-mono">{result.clarity}%</span></div>
                    <Progress value={result.clarity} />
                  </div>
                  {prev && current && <Compare prev={prev} cur={current} />}
                  {result.bottlenecks.length > 0 && (
                    <div><div className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Bottlenecks</div>
                      <ul className="list-disc space-y-0.5 pl-4 text-xs">{result.bottlenecks.map((b, i) => <li key={i}>{b}</li>)}</ul></div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
          {complete && result.weaknesses.length > 0 && (
            <Card>
              <CardHeader className="pb-1"><CardTitle>Weaknesses exposed</CardTitle></CardHeader>
              <CardContent>{result.weaknesses.map((w) => <WeaknessRow key={w.id} w={w} />)}</CardContent>
            </Card>
          )}
        </div>
      </div>

      {replay && <div ref={replayRef}><RunReplay run={replay} onClose={() => setReplay(null)} /></div>}

      <Card>
        <CardHeader className="pb-2"><CardTitle>Run history ({m.runs.length})</CardTitle>{m.runs.length > 0 && <p className="text-xs text-muted-foreground">Click a run to see its timeline, decisions and weaknesses.</p>}</CardHeader>
        <CardContent className="overflow-x-auto">
          {m.runs.length === 0 ? <EmptyState title="See where your model breaks" body="Pick a scenario and run it. Your results will appear here."
            action={<Button variant="outline" onClick={() => { scenariosRef.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "start" }); scenariosRef.current?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true }); }}><PlayCircle className="h-4 w-4" />Pick a scenario</Button>} /> : (
            <StackTable>
              <TableHeader><TableRow><TableHead>When</TableHead><TableHead>Scenario</TableHead><TableHead>Model</TableHead><TableHead>Decisions</TableHead><TableHead>Time</TableHead><TableHead>Risk</TableHead><TableHead>Outcome</TableHead><TableHead className="text-right">Score</TableHead></TableRow></TableHeader>
              <TableBody>
                {[...m.runs].reverse().slice(0, 25).map((r) => {
                  const s = SCENARIOS.find((x) => x.id === r.scenarioId);
                  const labels = s?.decisionPoints.map((d) => d.options.find((o) => o.id === r.choices[d.id])?.label).filter(Boolean).join(" → ");
                  return (
                    <TableRow key={r.id} className={cn("cursor-pointer hover:bg-muted/50", replay?.id === r.id && "bg-primary/5")} onClick={() => openReplay(r)}>
                      <TableCell className="whitespace-nowrap text-xs"><button type="button" className="underline-offset-2 hover:underline" onClick={(e) => { e.stopPropagation(); openReplay(r); }}>{fmtDayTime(r.date)}</button></TableCell>
                      <TableCell className="text-xs"><Badge variant="outline" className="mr-1 font-mono">{s?.code}</Badge>{s?.title}</TableCell>
                      <TableCell className="font-mono text-xs">v{r.modelVersion}</TableCell>
                      <TableCell className="max-w-64 truncate text-xs text-muted-foreground" title={labels}>{labels}</TableCell>
                      <TableCell className={cn("font-mono text-xs", r.result.totalHours > r.result.deadlineHours && "text-destructive")}>{r.result.totalHours}/{r.result.deadlineHours}h</TableCell>
                      <TableCell><span className={cn("rounded px-1.5 py-0.5 text-xs font-semibold", RISK_CLS[r.result.regulatoryRisk])}>{r.result.regulatoryRisk}</span></TableCell>
                      <TableCell><Badge variant={outcomeVariant(r.result)} className="text-xs">{outcomeLabel(r.result)}</Badge></TableCell>
                      <TableCell className="text-right font-mono font-semibold">{r.result.score}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </StackTable>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function RunReplay({ run, onClose }: { run: SimulationRun; onClose: () => void }) {
  const s = SCENARIOS.find((x) => x.id === run.scenarioId);
  const r = run.result;
  const decisions = s?.decisionPoints.map((d) => ({ prompt: d.prompt, label: d.options.find((o) => o.id === run.choices[d.id])?.label })).filter((d) => d.label) ?? [];
  return (
    <Card className="border-primary/40">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 pb-2">
        <div>
          <CardTitle>Replay: {s?.code} {s?.title}</CardTitle>
          <div className="text-xs text-muted-foreground">{fmtDayTime(run.date)} · model v{run.modelVersion} · score <span className="font-mono font-semibold">{r.score}</span> · {r.totalHours}h / {r.deadlineHours}h · <Badge variant={outcomeVariant(r)} className="text-xs">{outcomeLabel(r)}</Badge></div>
        </div>
        <Button size="sm" variant="ghost" onClick={onClose}>Close</Button>
      </CardHeader>
      <CardContent className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <ol className="relative space-y-2 border-l pl-5">
          {r.events.map((e, i) => {
            const K = KIND[e.kind];
            return (
              <li key={i}>
                <span className={cn("absolute -left-[9px] flex h-4 w-4 items-center justify-center rounded-full bg-background", K.cls)}><K.icon className="h-3.5 w-3.5" /></span>
                <div className="flex flex-wrap items-baseline gap-x-2"><span className="font-mono text-xs text-muted-foreground">T+{Math.round(e.t)}h</span><span className="text-xs font-semibold">{e.actor}</span></div>
                <div className={cn("text-sm", (e.kind === "failure" || e.kind === "bottleneck") && K.cls)}>{e.action}</div>
              </li>
            );
          })}
        </ol>
        <div className="space-y-3 text-xs">
          <div><div className="mb-1 font-medium uppercase tracking-wide text-muted-foreground">Decisions taken</div>
            {decisions.length ? <ul className="space-y-1">{decisions.map((d, i) => <li key={i}><span className="text-muted-foreground">{d.prompt}</span> → <span className="font-medium">{d.label}</span></li>)}</ul> : <p className="text-muted-foreground">No decision points reached.</p>}</div>
          {r.bottlenecks.length > 0 && <div><div className="mb-1 font-medium uppercase tracking-wide text-muted-foreground">Bottlenecks</div><ul className="list-disc space-y-0.5 pl-4">{r.bottlenecks.map((b, i) => <li key={i}>{b}</li>)}</ul></div>}
          {r.weaknesses.length > 0 && <div><div className="mb-1 font-medium uppercase tracking-wide text-muted-foreground">Weaknesses exposed</div>{r.weaknesses.map((w) => <WeaknessRow key={w.id} w={w} />)}</div>}
        </div>
      </CardContent>
    </Card>
  );
}

function Compare({ prev, cur }: { prev: SimulationRun; cur: SimulationRun }) {
  const ds = cur.result.score - prev.result.score;
  const dh = cur.result.totalHours - prev.result.totalHours;
  return (
    <div className="rounded-md border bg-muted/40 p-2 text-xs">
      <div className="mb-1 font-medium">vs your previous run with the same decisions (model v{prev.modelVersion})</div>
      <div className="flex gap-4">
        <span>Score <span className={cn("font-mono font-semibold", ds > 0 ? "text-success" : ds < 0 ? "text-destructive" : "")}>{ds > 0 ? "+" : ""}{ds}</span></span>
        <span>Time <span className={cn("font-mono font-semibold", dh < 0 ? "text-success" : dh > 0 ? "text-destructive" : "")}>{dh > 0 ? "+" : ""}{dh}h</span></span>
        <span>Risk {prev.result.regulatoryRisk} → {cur.result.regulatoryRisk}</span>
      </div>
    </div>
  );
}
