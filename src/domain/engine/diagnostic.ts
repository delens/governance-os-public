import type { ModelState, Severity } from "../types";
import { type DiagnosticDef, type EffortSize } from "../diagnostic";
import { MISSIONS } from "../missions";
import { questionsInPlay } from "./maturity";

const EFFORT_N: Record<EffortSize, number> = { S: 1, M: 2, L: 3 };

export interface StartItem {
  id: string;
  missionId: string;
  mission: string;
  title: string;
  action: string;
  situation: string;
  score: number;
  target: number;
  gap: number;
  impact: number;
  effort: EffortSize;
  effortN: number;
  severity: Severity;
  quickWin: boolean;
  fix: DiagnosticDef["fix"];
}

export function whereToStart(m: ModelState): StartItem[] {
  const targetOf = (missionId: string) => m.targets[missionId] ?? 4;
  return questionsInPlay(m)
    .map((q) => {
      const score = m.answers[q.id] ?? 1;
      const target = targetOf(q.missionId);
      const gap = Math.round((target - score) * 10) / 10;
      const severity: Severity = gap >= 2 ? "critical" : gap >= 1.5 ? "high" : gap >= 1 ? "medium" : "low";
      const quickWin = gap >= 1 && q.effort === "S" && q.impact >= 3;
      return {
        id: q.id, missionId: q.missionId, mission: MISSIONS.find((x) => x.id === q.missionId)?.name ?? q.missionId,
        title: q.title, action: q.action, situation: q.situation, score, target, gap, impact: q.impact, effort: q.effort,
        effortN: EFFORT_N[q.effort], severity, quickWin, fix: q.fix,
      };
    })
    .filter((i) => i.gap > 0)
    .sort((a, b) => (b.impact * b.gap) / b.effortN - (a.impact * a.gap) / a.effortN || b.impact - a.impact);
}

export type PlanHorizon = 30 | 60 | 90;
export interface PlanItem { horizon: PlanHorizon; item: StartItem }

/** Sequence the highest-leverage gaps into a 30 / 60 / 90-day plan. */
export function ninetyDayPlan(m: ModelState): PlanItem[] {
  const items = whereToStart(m);
  const used = new Set<string>();
  const take = (pred: (i: StartItem) => boolean, n: number, horizon: PlanHorizon): PlanItem[] => {
    const out: PlanItem[] = [];
    for (const i of items) {
      if (used.has(i.id) || !pred(i)) continue;
      used.add(i.id);
      out.push({ horizon, item: i });
      if (out.length >= n) break;
    }
    return out;
  };
  return [
    ...take((i) => i.quickWin, 4, 30),
    ...take((i) => i.impact >= 4, 4, 60),
    ...take(() => true, 4, 90),
  ];
}

export const horizonLabel = (h: PlanHorizon) => (h === 30 ? "First 30 days" : h === 60 ? "Days 31–60" : "Days 61–90");
/** Action to take, with the situation as the reason — used in every 90-day plan. */
export const planAction = (item: StartItem) => item.action;
export const planReason = (item: StartItem) => item.title;

