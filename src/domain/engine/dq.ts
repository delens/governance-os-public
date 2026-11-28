import type { AiDataset, DataElement, DQDimension, DQIssue, DQRule, ModelState, Severity } from "../types";
import { getRole, isVacant } from "./helpers";

/* ---------- DQ scorecard ---------- */

export interface DimensionScore { dimension: DQDimension; rules: number; passRate: number; threshold: number; breaches: number }

/** Average pass rate and library threshold per DQ dimension, with the number of CDE-level breaches. */
export function dimensionScorecard(m: ModelState): DimensionScore[] {
  const br = ruleBreaches(m);
  const dims = Array.from(new Set(m.dqRules.map((r) => r.dimension)));
  return dims.map((dimension) => {
    const rs = m.dqRules.filter((r) => r.dimension === dimension);
    const avg = (xs: number[]) => Math.round((xs.reduce((a, b) => a + b, 0) / (xs.length || 1)) * 10) / 10;
    return { dimension, rules: rs.length, passRate: avg(rs.map((r) => r.passRate)), threshold: avg(rs.map((r) => r.threshold)), breaches: br.filter((b) => b.rule.dimension === dimension).length };
  });
}

/** Issues opened and closed per month for the last `months` months (closing date = last history entry). */
export function issueTrend(m: ModelState, months = 6, now = Date.now()): { month: string; opened: number; closed: number; open: number }[] {
  const d = new Date(now);
  const keys = Array.from({ length: months }, (_, i) => { const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - (months - 1 - i), 1)); return x.toISOString().slice(0, 7); });
  const closedAt = (i: ModelState["dqIssues"][number]) => (i.stage === "Closed" ? (i.history[i.history.length - 1]?.at ?? i.opened).slice(0, 7) : null);
  return keys.map((k) => ({
    month: k,
    opened: m.dqIssues.filter((i) => i.opened.slice(0, 7) === k).length,
    closed: m.dqIssues.filter((i) => closedAt(i) === k).length,
    open: m.dqIssues.filter((i) => i.opened.slice(0, 7) <= k && (closedAt(i) === null || closedAt(i)! > k)).length,
  }));
}

/* ---------- DQ rules ---------- */

export const rulesForCde = (m: ModelState, cdeId: string): DQRule[] => m.dqRules.filter((r) => r.links.some((l) => l.cdeId === cdeId));

export const cdesWithoutRule = (m: ModelState): DataElement[] => m.cdes.filter((c) => rulesForCde(m, c.id).length === 0);

export const ruleCoveragePct = (m: ModelState): number => Math.round(((m.cdes.length - cdesWithoutRule(m).length) / (m.cdes.length || 1)) * 100);

export interface RuleBreach { rule: DQRule; cde: DataElement; tolerance: number }

/** Rule/CDE links whose latest pass rate is below the tolerance agreed for that CDE. */
export function ruleBreaches(m: ModelState): RuleBreach[] {
  const out: RuleBreach[] = [];
  for (const rule of m.dqRules) for (const l of rule.links) {
    const cde = m.cdes.find((c) => c.id === l.cdeId);
    if (cde && rule.passRate < l.tolerance) out.push({ rule, cde, tolerance: l.tolerance });
  }
  return out;
}

export type ToleranceFinding =
  | { kind: "loosened"; rule: DQRule; cde: DataElement; tolerance: number }
  | { kind: "conflict"; cde: DataElement; dimension: DQDimension; tolerances: number[]; ruleIds: string[] };

/**
 * Tolerance consistency: a CDE link looser than the library threshold of its rule, or
 * one CDE carrying different tolerances for the same dimension.
 */
export function toleranceFindings(m: ModelState): ToleranceFinding[] {
  const out: ToleranceFinding[] = [];
  for (const rule of m.dqRules) for (const l of rule.links) {
    const cde = m.cdes.find((c) => c.id === l.cdeId);
    if (cde && l.tolerance < rule.threshold) out.push({ kind: "loosened", rule, cde, tolerance: l.tolerance });
  }
  for (const cde of m.cdes) {
    const byDim = new Map<DQDimension, { t: number; id: string }[]>();
    for (const r of rulesForCde(m, cde.id)) {
      const t = r.links.find((l) => l.cdeId === cde.id)!.tolerance;
      byDim.set(r.dimension, [...(byDim.get(r.dimension) ?? []), { t, id: r.id }]);
    }
    for (const [dimension, list] of byDim) {
      const ts = [...new Set(list.map((x) => x.t))];
      if (ts.length > 1) out.push({ kind: "conflict", cde, dimension, tolerances: ts.sort((a, b) => a - b), ruleIds: list.map((x) => x.id) });
    }
  }
  return out;
}

/** Remediation text for a new DQ issue on a CDE, taken from the rules linked to it (breaching rules first). */
export function suggestedRemediation(m: ModelState, cdeId: string): { text: string; ruleIds: string[] } {
  const rules = rulesForCde(m, cdeId);
  if (!rules.length) return { text: "", ruleIds: [] };
  const tol = (r: DQRule) => r.links.find((l) => l.cdeId === cdeId)!.tolerance;
  const sorted = [...rules].sort((a, b) => Number(a.passRate >= tol(a)) - Number(b.passRate >= tol(b)));
  const text = sorted.map((r) => `${r.name} (${r.dimension}, pass ${r.passRate}% vs tolerance ${tol(r)}%): ${r.remediation}`).join("\n");
  return { text, ruleIds: sorted.map((r) => r.id) };
}

/* ---------- Ownership matrix consistency ---------- */

export interface OwnershipFinding { key: string; severity: Severity; title: string; evidence: string; cdeIds: string[] }

/**
 * Checks that each CDE's owner is a business data owner of the same domain, and its steward a
 * steward of the same domain. Findings are grouped by role so one misplaced role is one finding.
 */
export function ownershipFindings(m: ModelState): OwnershipFinding[] {
  const groups = new Map<string, OwnershipFinding>();
  const push = (key: string, sev: Severity, title: string, evidence: string, cdeId: string) => {
    const g = groups.get(key);
    if (g) g.cdeIds.push(cdeId);
    else groups.set(key, { key, severity: sev, title, evidence, cdeIds: [cdeId] });
  };
  for (const c of m.cdes) {
    const owner = c.ownerRoleId ? getRole(m, c.ownerRoleId) : undefined;
    if (owner && !isVacant(owner)) {
      if (owner.bodyId !== "b-owners")
        push(`owner-body|${owner.id}`, "medium", `${owner.name} acts as data owner outside the business owner body`, `Ownership of business data should sit with a business data owner; ${owner.name} is in ${m.bodies.find((b) => b.id === owner.bodyId)?.name ?? "another body"}.`, c.id);
      else if (owner.domain && owner.domain !== c.domain)
        push(`owner-domain|${owner.id}|${c.domain}`, "medium", `${owner.name} owns ${c.domain} CDEs`, `Owner domain ${owner.domain} differs from CDE domain ${c.domain}.`, c.id);
    }
    const st = c.stewardRoleId ? getRole(m, c.stewardRoleId) : undefined;
    if (st && st.domain && st.domain !== c.domain)
      push(`steward-domain|${st.id}|${c.domain}`, "low", `${st.name} stewards ${c.domain} CDEs`, `Steward domain ${st.domain} differs from CDE domain ${c.domain}.`, c.id);
    if (st && owner && st.id === owner.id)
      push(`same-role|${st.id}`, "low", `${st.name} is both owner and steward`, "Owner and steward should be different roles (accountability vs day-to-day care).", c.id);
  }
  return [...groups.values()];
}

/* ---------- AI training-data bias screen ---------- */

/** Four-fifths rule of thumb. A screening heuristic, not a legal test. */
export const DI_THRESHOLD = 0.8;

export interface BiasResult { ds: AiDataset; ratio: number | null; flagged: boolean; note: string }

/** Disparate-impact ratio = positive rate (comparison group) / positive rate (reference group). */
export function biasScreen(ds: AiDataset): BiasResult {
  if (ds.privilegedRate <= 0) return { ds, ratio: null, flagged: true, note: "Undefined: the reference group has no positive outcomes." };
  const ratio = Math.round((ds.unprivilegedRate / ds.privilegedRate) * 100) / 100;
  const flagged = ratio < DI_THRESHOLD;
  return { ds, ratio, flagged, note: flagged ? `Ratio ${ratio} is below ${DI_THRESHOLD}: examine the data for possible bias.` : `Ratio ${ratio} is at or above ${DI_THRESHOLD}.` };
}

export const BIAS_DISCLAIMER =
  "Heuristic screen only. The disparate-impact ratio and the 0.8 (four-fifths) rule of thumb flag datasets for examination; they do not prove or rule out discrimination and are not on their own sufficient for legal or regulatory compliance (for example under EU AI Act Art. 10).";

const PLACEHOLDER = /^(to be (analysed|analyzed|defined|determined|confirmed)|tbd|tbc|n\/?a|none|unknown|pending|todo|-+|—|\?+)\.?$/i;

/** True when a text field still holds a stand-in like "To be analysed" or is too short to mean anything. */
export function isPlaceholder(text: string | undefined | null): boolean {
  const t = (text ?? "").trim();
  return t.length < 8 || PLACEHOLDER.test(t);
}

/** Why an issue cannot be closed yet, or null when it can. */
export function closeBlocker(i: DQIssue): string | null {
  const missing = [isPlaceholder(i.rootCause) && "root cause", isPlaceholder(i.remediation) && "remediation"].filter(Boolean);
  return missing.length ? `Write the ${missing.join(" and ")} before closing this issue.` : null;
}
