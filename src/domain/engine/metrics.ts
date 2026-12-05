import { aiRulesCoverage } from "./ai-rules";
import { ruleCoveragePct } from "./dq";
import { effectiveArtefact } from "./delivery";
import type { DQIssue, Kpi, ModelState } from "../types";

/** When an issue was closed: the last "Closed" step in its history. */
export function issueClosedAt(i: DQIssue): string | undefined {
  if (i.stage !== "Closed") return undefined;
  return [...i.history].reverse().find((h) => h.stage === "Closed")?.at;
}

const closedIssues = (m: ModelState) => m.dqIssues.filter((i) => issueClosedAt(i) && Date.parse(i.opened));

/** Share of closed issues closed on or before their SLA date; undefined when nothing is closed. */
export function dqSlaClosurePct(m: ModelState): number | undefined {
  const c = closedIssues(m);
  if (!c.length) return undefined;
  return Math.round((c.filter((i) => Date.parse(issueClosedAt(i)!) <= Date.parse(i.slaDue)).length / c.length) * 100);
}

/** Mean days from logging to closing, one decimal; undefined when nothing is closed. */
export function dqAvgResolutionDays(m: ModelState): number | undefined {
  const c = closedIssues(m);
  if (!c.length) return undefined;
  const days = c.reduce((a, i) => a + (Date.parse(issueClosedAt(i)!) - Date.parse(i.opened)) / 86400000, 0) / c.length;
  return Math.round(days * 10) / 10;
}

/** Availability for governance (%) below which a role is shown as Low capacity. */
export const STEWARD_MIN_AVAILABILITY = 50;

export function kpiCurrent(m: ModelState, k: Kpi): number {
  const n = m.cdes.length || 1;
  switch (k.metric) {
    case "ai_rules_covered": return aiRulesCoverage(m);
    case "cde_owned": return Math.round((m.cdes.filter((c) => c.ownerRoleId).length / n) * 100);
    case "cde_certified": return Math.round((m.cdes.filter((c) => c.certified).length / n) * 100);
    // Every critical data element counts, whether it feeds a statutory report or an operational one.
    case "lineage": return Math.round(m.cdes.reduce((a, c) => a + c.lineageCoverage, 0) / n);
    case "open_critical_dq": return m.dqIssues.filter((i) => i.severity === "critical" && i.stage !== "Closed").length;
    // Share of steward seats with a named person who has at least half their time for governance.
    // A vacant seat or 0% availability counts as not enough time. Matches "Low capacity" (< 50%) on Operating model.
    case "steward_util": {
      const st = m.roles.filter((r) => r.bodyId === "b-stewards");
      return st.length ? Math.round((st.filter((r) => r.holder && r.capacity >= STEWARD_MIN_AVAILABILITY).length / st.length) * 100) : 0;
    }
    case "cde_rule_coverage": return ruleCoveragePct(m);
    case "terms_approved": return (m.terms ?? []).filter((t) => t.status === "Approved").length;
    case "cde_term_linked": {
      const linked = new Set((m.terms ?? []).filter((t) => t.status === "Approved").flatMap((t) => t.cdeIds));
      return Math.round((m.cdes.filter((c) => linked.has(c.id)).length / n) * 100);
    }
    case "flows_controlled": {
      const f = m.flows ?? [];
      return f.length ? Math.round((f.filter((x) => x.controlled).length / f.length) * 100) : 0;
    }
    case "artefacts_approved": {
      const ids = Object.keys(m.artefacts ?? {});
      return ids.length ? Math.round((ids.filter((id) => effectiveArtefact(m, id) === "Approved").length / ids.length) * 100) : 0;
    }
    case "dq_sla_closure": return dqSlaClosurePct(m) ?? k.current;
    case "dq_avg_resolution": return dqAvgResolutionDays(m) ?? k.current;
    default: return k.current;
  }
}

export type Rag = "green" | "amber" | "red";
export function kpiRag(m: ModelState, k: Kpi): Rag {
  const c = kpiCurrent(m, k);
  if (k.direction === "higher") {
    if (c >= k.target) return "green";
    return c >= k.target * 0.85 ? "amber" : "red";
  }
  if (c <= k.target) return "green";
  return c <= (k.target === 0 ? 1 : k.target * 1.2) ? "amber" : "red";
}

export const pctOwned = (m: ModelState) => Math.round((m.cdes.filter((c) => c.ownerRoleId).length / (m.cdes.length || 1)) * 100);

/**
 * Lines a KPI's trend up with its live value: the history keeps its shape but is rescaled so
 * the last point equals what the metric shows today.
 */
export function alignKpiHistory(m: ModelState): void {
  for (const k of m.kpis) {
    if (!k.metric || !k.history.length) continue;
    const live = kpiCurrent(m, k);
    const last = k.history[k.history.length - 1]!;
    const cap = k.unit === "%" ? 100 : Infinity;
    const round = (v: number) => (k.unit === "days" ? Math.round(v * 10) / 10 : Math.round(v));
    k.history = last > 0
      ? k.history.map((h, i) => (i === k.history.length - 1 ? live : Math.min(cap, Math.max(0, round((h * live) / last)))))
      : [...k.history.slice(0, -1), live];
  }
}

/**
 * The points behind a measure's sparkline. With two or more closed periods that recorded the measure,
 * the line is those period values (oldest first) plus today's value; otherwise the typed history plus today's value.
 */
export function kpiTrend(m: ModelState, k: Kpi): number[] {
  const now = kpiCurrent(m, k);
  const snaps = [...(m.periods ?? [])].filter((p) => typeof p.kpis[k.id] === "number").sort((a, b) => a.at.localeCompare(b.at));
  if (snaps.length >= 2) return [...snaps.map((p) => p.kpis[k.id]!), now];
  return [...k.history, now];
}

/** Sets each live measure's stored value (and the last typed history point) to what the model shows today. */
export function alignKpisToModel(m: ModelState): void {
  for (const k of m.kpis) {
    if (!k.metric) continue;
    const v = kpiCurrent(m, k);
    k.current = v;
    if (k.history.length) k.history = [...k.history.slice(0, -1), v];
  }
}
