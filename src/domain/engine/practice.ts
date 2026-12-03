import type { ModelState } from "../types";
import {
  ADOPTION_CHECKPOINTS,
  PRACTICE_ACTIVITIES,
  activitiesFor,
  metricsFor,
  practicesForMission,
  type ActivityStatus,
  type PracticeMetricDef,
} from "../practice";
import { pctOwned } from "./metrics";
import { ruleCoveragePct, biasScreen } from "./dq";
import { glossaryStats } from "./knowledge";
import { effectiveActivity } from "./delivery";

const WEIGHT: Record<ActivityStatus, number> = { not_started: 0, in_progress: 0.5, done: 1 };

export function activityPct(m: ModelState, areaId?: string): number {
  const acts = !areaId ? PRACTICE_ACTIVITIES : (activitiesFor(areaId).length ? activitiesFor(areaId) : practicesForMission(areaId));
  if (!acts.length) return 0;
  const sum = acts.reduce((a, x) => { const st = effectiveActivity(m, x.id); return a + (st === "done_unverified" || st === "awaiting_review" ? WEIGHT.in_progress : WEIGHT[st]); }, 0);
  return Math.round((sum / acts.length) * 100);
}

export function liveMetricValue(m: ModelState, def: PracticeMetricDef, now = Date.now()): number | null {
  if (def.kind !== "live") return null;
  const sys = m.systems ?? [];
  const flows = m.flows ?? [];
  switch (def.id) {
    case "governance-m1": return pctOwned(m);
    case "architecture-m2": return m.cdes.length ? Math.round((m.cdes.filter((c) => (m.flows ?? []).some((f) => f.cdeIds.includes(c.id))).length / m.cdes.length) * 100) : 0;
    case "storage-m1": {
      const crit = sys.filter((s) => s.classification === "Confidential" || s.classification === "Restricted");
      return crit.length ? Math.round((crit.filter((s) => s.recoveryTested).length / crit.length) * 100) : 0;
    }
    case "security-m1": return sys.length ? Math.round((sys.filter((s) => s.classification).length / sys.length) * 100) : 0;
    case "integration-m1": return flows.length ? Math.round((flows.filter((f) => f.controlled).length / flows.length) * 100) : 0;
    case "integration-m2": return flows.filter((f) => f.mode === "Manual").length;
    case "metadata-m1": return glossaryStats(m, now).approved;
    case "metadata-m2": return glossaryStats(m, now).cdeLinkedPct;
    case "dq-m1": return ruleCoveragePct(m);
    case "dq-m2": return m.dqIssues.filter((i) => i.severity === "critical" && i.stage !== "Closed").length;
    case "ai-m1": return m.aiDatasets.length ? Math.round((m.aiDatasets.filter((d) => d.documented).length / m.aiDatasets.length) * 100) : 0;
    case "ai-m2": return m.aiDatasets.filter((d) => biasScreen(d).flagged).length;
    case "ethics-m1": return (m.ethicsReviews ?? []).filter((r) => r.status === "Approved").length;
    case "change-m1": {
      const plan = m.commsPlan ?? [];
      return plan.length ? Math.round((plan.filter((c) => c.status === "Done").length / plan.length) * 100) : 0;
    }
    case "change-m2": {
      const vals = ADOPTION_CHECKPOINTS.map((c) => m.adoption?.[c.id] ?? 1);
      return Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10;
    }
    default: return null;
  }
}

export function metricCurrent(m: ModelState, def: PracticeMetricDef, now = Date.now()): number {
  const live = liveMetricValue(m, def, now);
  if (live !== null) return live;
  return (m.areaMetricValues ?? {})[def.id] ?? 0;
}

export function metricRag(m: ModelState, def: PracticeMetricDef): "green" | "amber" | "red" {
  const cur = metricCurrent(m, def);
  if (def.direction === "higher") return cur >= def.target ? "green" : cur >= def.target * 0.8 ? "amber" : "red";
  return cur <= def.target ? "green" : cur <= def.target * 1.25 ? "amber" : "red";
}

export function practiceSnapshot(m: ModelState, areaId: string, _now = Date.now()) {
  const acts = activitiesFor(areaId);
  const done = acts.filter((a) => effectiveActivity(m, a.id) === "done").length;
  const mets = metricsFor(areaId);
  return { activityPct: activityPct(m, areaId), activities: acts.length, done, metricsOnTarget: mets.filter((d) => metricRag(m, d) === "green").length, metrics: mets.length };
}
