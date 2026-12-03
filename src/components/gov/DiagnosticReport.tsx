import { Link } from "@tanstack/react-router";
import { MaturityRadar } from "@/components/gov/charts";
import { SevBadge } from "@/components/gov/ui";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { MISSIONS } from "@/domain/missions";
import { horizonLabel, ninetyDayPlan, whereToStart } from "@/domain/engine/diagnostic";
import { assessedMissionIds, missionScores, overallMaturity } from "@/domain/engine/maturity";
import { maturityLevel } from "@/domain/practice";
import type { ModelState } from "@/domain/types";

export function DiagnosticReport({ model, showRoadmapCta = false }: { model: ModelState; showRoadmapCta?: boolean }) {
  const scores = missionScores(model);
  const start = whereToStart(model);
  const plan = ninetyDayPlan(model);
  const overall = overallMaturity(model);
  const level = maturityLevel(overall);
  const assessed = assessedMissionIds(model).length;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-1">
          <CardTitle className="flex items-center justify-between text-sm">Practice across missions <span className="font-mono">{overall} / 5</span></CardTitle>
          <CardDescription className="text-xs">{level.name} — {level.criteria}{assessed < MISSIONS.length && <span data-testid="assessed-note"> Based on the {assessed} of {MISSIONS.length} missions you answered; the others show 0 until you assess them.</span>}</CardDescription>
        </CardHeader>
        <CardContent><MaturityRadar data={scores} height={240} /></CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Where to start</CardTitle>
          <CardDescription className="text-xs">Higher impact and lower effort first.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-2">
            {[
              { label: "Do now", pred: (i: (typeof start)[number]) => i.effort === "S" && i.impact >= 4 },
              { label: "Plan next", pred: (i: (typeof start)[number]) => i.effort !== "S" && i.impact >= 4 },
              { label: "Easy lifts", pred: (i: (typeof start)[number]) => i.effort === "S" && i.impact < 4 },
              { label: "Later", pred: (i: (typeof start)[number]) => i.effort !== "S" && i.impact < 4 },
            ].map((c) => {
              const its = start.filter(c.pred);
              return (
                <div key={c.label} className="rounded-md border bg-muted/30 p-2">
                  <div className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{c.label}</div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {its.length === 0 && <span className="text-[11px] text-muted-foreground">—</span>}
                    {its.map((i) => (
                      <span key={i.id} className={cn("rounded px-1.5 py-0.5 text-[10px] font-medium", i.quickWin ? "bg-success/15 text-success" : "bg-background")}>
                        {MISSIONS.find((x) => x.id === i.missionId)?.short}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
          {start.filter((i) => i.quickWin).length > 0 && (
            <div className="mt-3">
              <div className="mb-1 text-xs font-medium text-muted-foreground">Quick wins</div>
              <ul className="space-y-1">
                {start.filter((i) => i.quickWin).slice(0, 4).map((i) => (
                  <li key={i.id} className="text-xs">{i.title}</li>
                ))}
              </ul>
            </div>
          )}
          {start.length === 0 && <p className="text-sm text-muted-foreground">Every situation is at or above its target.</p>}
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">90-day plan</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {plan.length === 0 && <p className="text-sm text-muted-foreground">No gaps to plan yet.</p>}
          {([30, 60, 90] as const).map((h) => {
            const its = plan.filter((x) => x.horizon === h);
            if (!its.length) return null;
            return (
              <div key={h}>
                <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{horizonLabel(h)}</div>
                <ul className="mt-1 space-y-1">{its.map(({ item }) => (
                  <li key={item.id} className="flex items-start justify-between gap-2 text-xs">
                    <span>{item.title}</span>
                    <SevBadge s={item.severity} />
                  </li>
                ))}</ul>
              </div>
            );
          })}
          {showRoadmapCta && (
            <Button asChild size="sm" variant="outline" className="w-full"><Link to="/roadmap">Open the roadmap</Link></Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
