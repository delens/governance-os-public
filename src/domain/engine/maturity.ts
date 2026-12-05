import type { ModelState, Severity } from "../types";
import { DIAGNOSTIC } from "../diagnostic";
import { MISSIONS } from "../missions";
import type { MissionId } from "../missions";

export interface DomainScore { domain: string; missionId: MissionId; score: number; target: number }
export interface Gap { domain: string; missionId: MissionId; current: number; target: number; gap: number; severity: Severity; action: string }

const ACTIONS: Record<MissionId, string> = {
  decide: "Name owners, write down decision rights, and make the operating model the way decisions actually get made.",
  trust: "Put rules and tolerances on the figures that run the business, and give every critical issue an owner and a deadline.",
  know: "Agree meanings in the glossary, keep lineage current for critical figures, and describe new data before it is widely used.",
  protect: "Recertify access to sensitive data, review significant uses before they go live, and document the data behind AI systems.",
  estate: "Give critical entities a trusted record, test recovery, and onboard new sources through an agreed path.",
  stick: "Sponsor the change, run the communication plan, and measure whether people actually work differently.",
};

export function questionsInPlay(m: ModelState) {
  return m.diagnosticMode === "quick" ? DIAGNOSTIC.filter((q) => q.inQuick) : DIAGNOSTIC;
}

export function missionScores(m: ModelState): DomainScore[] {
  const qs = questionsInPlay(m);
  return MISSIONS.map((mission) => {
    const own = qs.filter((q) => q.missionId === mission.id);
    const vals = own.map((q) => m.answers[q.id] ?? 1);
    const score = vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : 0;
    return { domain: mission.name, missionId: mission.id, score, target: m.targets[mission.id] ?? 4 };
  });
}

/** Missions with at least one question in play; the quick diagnostic covers only three. */
export function assessedMissionIds(m: ModelState): string[] {
  const qs = questionsInPlay(m);
  return MISSIONS.filter((mission) => qs.some((q) => q.missionId === mission.id)).map((x) => x.id);
}

/** Missions with at least one answered situation: what "N of 6 missions assessed" counts. */
export function answeredMissionIds(m: ModelState): string[] {
  const qs = questionsInPlay(m).filter((q) => m.answers[q.id] != null);
  return MISSIONS.filter((mission) => qs.some((q) => q.missionId === mission.id)).map((x) => x.id);
}

/** Label for the maturity figure: "Not assessed yet" before any answer, else the level and how many missions it covers. */
export function maturityFigure(m: ModelState, maturity: number, name: string): { value: string; sub: string } {
  const n = answeredMissionIds(m).length;
  if (n === 0) return { value: "—", sub: "Not assessed yet: answer the diagnostic" };
  return { value: `${maturity} / 5`, sub: n < 6 ? `${name} · ${n} of 6 missions assessed` : name };
}

/** Seats with no person: vacant ones (a real gap) and starter seats still to be named. */
export function seatCounts(m: ModelState): { named: number; vacant: number; toName: number } {
  const named = m.roles.filter((r) => r.holder).length;
  const toName = m.roles.filter((r) => !r.holder && r.template === true).length;
  return { named, vacant: m.roles.length - named - toName, toName };
}
export const seatSub = (c: { vacant: number; toName: number }): string =>
  c.vacant + c.toName === 0 ? "every role held" : [c.vacant && `${c.vacant} vacant`, c.toName && `${c.toName} starter seat${c.toName === 1 ? "" : "s"} to name`].filter(Boolean).join(", ");

export function overallMaturity(m: ModelState): number {
  const assessed = new Set(assessedMissionIds(m));
  const s = missionScores(m).filter((x) => assessed.has(x.missionId));
  return Math.round((s.reduce((a, b) => a + b.score, 0) / (s.length || 1)) * 10) / 10;
}

export function gapList(m: ModelState): Gap[] {
  return missionScores(m)
    .map((d) => {
      const gap = Math.round((d.target - d.score) * 10) / 10;
      const severity: Severity = gap >= 2 ? "critical" : gap >= 1.5 ? "high" : gap >= 1 ? "medium" : "low";
      return { domain: d.domain, missionId: d.missionId, current: d.score, target: d.target, gap, severity, action: ACTIONS[d.missionId] };
    })
    .filter((g) => g.gap > 0)
    .sort((a, b) => b.gap - a.gap);
}

/** Backward-compatible alias used by older engine helpers. */
export const domainScores = missionScores;
