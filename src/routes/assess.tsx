import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ArrowRight, Check, ChevronDown } from "lucide-react";
import { PageHeader, GapBadge } from "@/components/gov/ui";
import { MaturityRadar } from "@/components/gov/charts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useGov, useModel } from "@/store/model";
import { missionScores, overallMaturity, questionsInPlay } from "@/domain/engine/maturity";
import { horizonLabel, ninetyDayPlan, planAction, planReason, whereToStart } from "@/domain/engine/ninety-day-plan";
import { CONFIDENCE, DIAGNOSTIC, diagnosticById, type Confidence } from "@/domain/diagnostic";
import { MISSIONS } from "@/domain/missions";
import { MATURITY_FLOOR, MATURITY_LEVELS, maturityLevel } from "@/domain/practice";
import { canUse } from "@/lib/cloud/plans";
import { useAuth } from "@/lib/cloud/session";
import { Paywall } from "@/components/gov/Paywall";

export const Route = createFileRoute("/assess")({
  head: () => ({ meta: [
    { title: "Diagnose · Governance OS" },
    { name: "description", content: "A scenario diagnostic for your data governance operating model." },
    { property: "og:title", content: "Diagnose · Governance OS" },
    { property: "og:description", content: "A scenario diagnostic for your data governance operating model." },
  ] }),
  component: Assess,
});

function Assess() {
  const { plan: accountPlan } = useAuth();
  const canFull = canUse(accountPlan, "full-diagnostic");
  const [wantFull, setWantFull] = useState(false);
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const setAnswer = useGov((s) => s.setAnswer);
  const qs = useMemo(() => questionsInPlay(m), [m]);
  const scores = useMemo(() => missionScores(m), [m]);
  const start = useMemo(() => whereToStart(m), [m]);
  const plan = useMemo(() => ninetyDayPlan(m), [m]);
  const overall = overallMaturity(m);
  const level = maturityLevel(overall);
  const [mission, setMission] = useState("all");
  const [openId, setOpenId] = useState(qs[0]?.id ?? "");
  const shown = mission === "all" ? qs : qs.filter((q) => q.missionId === mission);
  const answered = qs.filter((q) => m.answers[q.id] != null).length;
  const current = diagnosticById(openId) ?? shown[0];
  // Group by mission. On phones a group starts open only if it holds the open question; tapping its header flips that.
  const groups = mission === "all"
    ? MISSIONS.map((ms) => ({ id: ms.id, name: ms.name, qs: shown.filter((q) => q.missionId === ms.id) })).filter((g) => g.qs.length > 0)
    : [{ id: mission, name: MISSIONS.find((x) => x.id === mission)?.name ?? "", qs: shown }];
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set());
  const toggleGroup = (id: string) => setOpenGroups((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });

  const setMode = (mode: "quick" | "full") => {
    if (mode === "full" && !canFull) { setWantFull(true); return; }
    setWantFull(false);
    edit((x) => { x.diagnosticMode = mode; });
    const next = (mode === "quick" ? DIAGNOSTIC.filter((q) => q.inQuick) : DIAGNOSTIC)[0];
    if (next) setOpenId(next.id);
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Diagnose" desc="Optional. Three short workplace situations, or the longer set if you want more detail." />

      {wantFull && !canFull && <Paywall feature="full-diagnostic" />}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex w-full rounded-lg border bg-muted/50 p-1 shadow-xs sm:w-auto">
          {([["quick", "Quick · 3 situations"], ["full", "Full · 18 situations"]] as const).map(([id, label]) => (
            <Button key={id} size="sm" variant={(m.diagnosticMode ?? "full") === id ? "default" : "ghost"} className="h-8 flex-1 sm:flex-none" onClick={() => setMode(id)}>{label}</Button>
          ))}
        </div>
        <div className="w-fit rounded-full border bg-card px-3 py-1.5 text-xs text-muted-foreground shadow-xs">{answered} of {qs.length} answered · current practice <span className="font-medium text-foreground">{overall} · {level.name}</span></div>
      </div>

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by mission">
        {[{ id: "all", short: "All missions" }, ...MISSIONS].map((a) => (
          <Button key={a.id} size="sm" variant={mission === a.id ? "default" : "outline"} className="h-8 rounded-full px-3 text-xs" aria-pressed={mission === a.id} onClick={() => setMission(a.id)}>{a.short}</Button>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-3">
          {groups.map((g) => {
            const done = g.qs.filter((q) => m.answers[q.id] != null).length;
            const isOpen = g.qs.some((q) => q.id === current?.id) !== openGroups.has(g.id);
            return (
              <section key={g.id} aria-label={g.name} data-testid="diag-group">
                {groups.length > 1 && (
                  <button type="button" className="flex w-full items-center justify-between gap-2 py-1 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground sm:pointer-events-none"
                    aria-expanded={isOpen} onClick={() => toggleGroup(g.id)}>
                    <span>{g.name} <span className="font-mono font-normal normal-case">· {done} of {g.qs.length} answered</span></span>
                    <ChevronDown aria-hidden="true" className={cn("h-4 w-4 transition-transform sm:hidden", isOpen && "rotate-180")} />
                  </button>
                )}
                <ol className={cn("grid gap-2", !isOpen && "hidden sm:grid")}>
                  {g.qs.map((q) => { const i = shown.indexOf(q);
              const val = m.answers[q.id];
              const active = current?.id === q.id;
              return (
                <li key={q.id}>
                  <button type="button" onClick={() => setOpenId(q.id)}
                    className={cn("flex w-full items-start gap-3 rounded-xl border bg-card p-3.5 text-left shadow-xs transition-[border-color,box-shadow,background-color] hover:border-primary/40 hover:shadow-card", active && "border-primary bg-primary/[0.045] ring-1 ring-primary/30")}>
                    <span className={cn("mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-xs", val ? "bg-success/15 text-success" : "bg-muted text-muted-foreground")}>{val ? <Check className="h-3.5 w-3.5" /> : i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium">{q.title}</span>
                        <Badge variant="outline" className="text-xs">{MISSIONS.find((x) => x.id === q.missionId)?.short}</Badge>
                      </span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">{q.situation}</span>
                    </span>
                  </button>
                  {active && current && (
                    <div className="content-enter mt-2 space-y-4 rounded-xl border bg-card p-4 shadow-card sm:p-5">
                      <p className="text-sm font-medium leading-relaxed">{current.situation}</p>
                      <fieldset className="space-y-2">
                        <legend className="sr-only">What happens today</legend>
                        {current.levels.map((label, idx) => {
                          const n = idx + 1;
                          const on = (m.answers[current.id] ?? 0) === n;
                          return (
                            <label key={n} className={cn("flex min-h-11 cursor-pointer gap-3 rounded-lg border bg-background p-3.5 text-sm leading-relaxed transition-[border-color,background-color,box-shadow] hover:border-primary/40 hover:bg-accent/40", on && "border-primary bg-primary/[0.055] shadow-xs")}>
                              <input type="radio" className="mt-1 h-4 w-4 shrink-0 accent-primary" name={current.id} checked={on} onChange={() => setAnswer(current.id, n)} />
                              <span>
                                {m.answers[current.id] != null && <span className="block text-xs font-medium text-muted-foreground" data-testid="level-name">{MATURITY_LEVELS[idx]!.name}</span>}
                                {label}
                              </span>
                            </label>
                          );
                        })}
                      </fieldset>
                      <div className="grid gap-3 sm:grid-cols-[1fr_11rem]">
                        <div>
                          <div className="mb-1 text-xs font-medium text-muted-foreground">Notes or evidence (optional)</div>
                          <Textarea className="min-h-20 text-sm" value={m.diagnosticNotes?.[current.id] ?? ""} placeholder="A policy, a ticket, a meeting — whatever would help a colleague see why you chose this."
                            onChange={(e) => edit((x) => { (x.diagnosticNotes ??= {})[current.id] = e.target.value; })} />
                        </div>
                        <div>
                          <div className="mb-1 text-xs font-medium text-muted-foreground">How sure are you?</div>
                          <Select value={m.diagnosticConfidence?.[current.id] ?? ""} onValueChange={(v) => edit((x) => { (x.diagnosticConfidence ??= {})[current.id] = v as Confidence; })}>
                            <SelectTrigger className="h-9" aria-label="Confidence"><SelectValue placeholder="Optional" /></SelectTrigger>
                            <SelectContent>{CONFIDENCE.map((c) => <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>)}</SelectContent>
                          </Select>
                        </div>
                      </div>
                    </div>
                  )}
                </li>
              );
                  })}
                </ol>
              </section>
            );
          })}
        </div>

        <div className="space-y-4 xl:sticky xl:top-16 xl:self-start">
          <Card>
            <CardHeader className="pb-1">
              <CardTitle className="flex items-center justify-between text-sm">Practice across missions <span className="font-mono">{overall} / 5</span></CardTitle>
              <CardDescription className="text-xs">{level.name} — {level.criteria}</CardDescription>
            </CardHeader>
            <CardContent><MaturityRadar data={scores} height={240} /></CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle>Where to start</CardTitle>
              <CardDescription className="text-xs">Higher impact and lower effort first; quick wins are marked. Open a situation to change its answer.</CardDescription>
            </CardHeader>
            <CardContent>
              <Heatmap items={start} onOpen={setOpenId} />
              {start.length === 0 && <p className="text-sm text-muted-foreground">Every situation is at or above its target. Keep the notes current as the work changes.</p>}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2"><CardTitle>90-day plan</CardTitle><CardDescription className="text-xs">Each item shows how many levels it sits below the target you set for its mission. The weak spots found in the model itself are on Review.</CardDescription></CardHeader>
            <CardContent className="space-y-3">
              {plan.length === 0 && <p className="text-sm text-muted-foreground">No gaps to plan yet.</p>}
              {([30, 60, 90] as const).map((h) => {
                const its = plan.filter((x) => x.horizon === h);
                if (!its.length) return null;
                return (
                  <div key={h}>
                    <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{horizonLabel(h)}</div>
                    <ul className="mt-1 space-y-1">{its.map(({ item }) => (
                      <li key={item.id} className="flex items-start justify-between gap-2 text-xs">
                        <button type="button" className="text-left hover:underline" onClick={() => setOpenId(item.id)} data-testid="plan-action"><span className="font-medium">{planAction(item)}</span><span className="text-muted-foreground"> · {planReason(item)}</span></button>
                        <GapBadge gap={item.gap} />
                      </li>
                    ))}</ul>
                  </div>
                );
              })}
              <Button asChild size="sm" variant="outline" className="w-full"><Link to="/roadmap">Open the roadmap <ArrowRight className="h-4 w-4" /></Link></Button>
            </CardContent>
          </Card>
          <p className="text-xs text-muted-foreground">{MATURITY_FLOOR.name}: {MATURITY_FLOOR.criteria}</p>
        </div>
      </div>
    </div>
  );
}

const CELL_PREVIEW = 4;

function Heatmap({ items, onOpen }: { items: ReturnType<typeof whereToStart>; onOpen: (id: string) => void }) {
  const cells = [
    { effort: "S", impact: "high", label: "Do now", pred: (i: (typeof items)[number]) => i.effort === "S" && i.impact >= 4 },
    { effort: "M", impact: "high", label: "Plan next", pred: (i: (typeof items)[number]) => i.effort !== "S" && i.impact >= 4 },
    { effort: "S", impact: "rest", label: "Easy lifts", pred: (i: (typeof items)[number]) => i.effort === "S" && i.impact < 4 },
    { effort: "M", impact: "rest", label: "Later", pred: (i: (typeof items)[number]) => i.effort !== "S" && i.impact < 4 },
  ];
  const [openCell, setOpenCell] = useState<string | null>(null);
  return (
    <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-1">
      {cells.map((c) => {
        const all = items.filter(c.pred);
        const its = openCell === c.label ? all : all.slice(0, CELL_PREVIEW);
        return (
          <div key={c.label} className="rounded-md border bg-muted/30 p-2">
            <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{c.label}</div>
            <div className="mt-1 space-y-1">
              {its.length === 0 && <span className="text-xs text-muted-foreground">—</span>}
              {its.map((i) => (
                <button key={i.id} type="button" data-testid="start-item" onClick={() => onOpen(i.id)}
                  className={cn("block w-full rounded px-1.5 py-1 text-left text-xs hover:underline", i.quickWin ? "bg-success/15 text-success" : "bg-background")}>
                  <span className="font-medium">{i.title}</span>
                  <span className="text-muted-foreground"> · {MISSIONS.find((x) => x.id === i.missionId)?.short}{i.quickWin ? " · quick win" : ""}</span>
                </button>
              ))}
              {all.length > CELL_PREVIEW && (
                <button type="button" data-testid="start-more" aria-expanded={openCell === c.label} onClick={() => setOpenCell(openCell === c.label ? null : c.label)}
                  className="px-1.5 text-xs font-medium text-primary hover:underline">
                  {openCell === c.label ? "Show fewer" : `Show ${all.length - CELL_PREVIEW} more`}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
