import type { AiDataset, DataElement, DQBands, DQDimension, DQIssue, DQRule, DQRuleLink, ModelState, Severity } from "../types";
import { getRole, isVacant } from "./helpers";
import { newId } from "./ids";

/* ---------- Threshold bands and business / technical rules ---------- */

/** Default bands: target 99%, acceptable 97.5%, minimum 95%. */
export const DEFAULT_BANDS: DQBands = { target: 99, acceptable: 97.5, minimum: 95 };

export type BandStatus = "green" | "amber" | "red";

const r1 = (x: number) => Math.round(x * 10) / 10;
const pct = (x: unknown, fallback: number) => (typeof x === "number" && Number.isFinite(x) ? Math.min(100, Math.max(0, x)) : fallback);

/**
 * Bands for a rule that only has a minimum (saved before bands existed): the default bands when the minimum
 * is the default 95%, otherwise a target of 99% (100% for a minimum of 99% or more) and an acceptable level
 * half-way between minimum and target.
 */
export function bandsFromMinimum(minimum: number): DQBands {
  if (minimum === DEFAULT_BANDS.minimum) return { ...DEFAULT_BANDS };
  const target = minimum >= 99 ? 100 : Math.max(99, minimum);
  const acceptable = Math.max(minimum, Math.min(target, minimum < 95 ? DEFAULT_BANDS.acceptable : r1((minimum + target) / 2)));
  return { target, acceptable, minimum };
}

/** Status of a pass rate against bands: green at or above acceptable, amber from minimum, red below minimum. */
export function bandStatus(passRate: number, b: DQBands): BandStatus {
  if (passRate >= b.acceptable) return "green";
  if (passRate >= b.minimum) return "amber";
  return "red";
}

export const BAND_LABEL: Record<BandStatus, string> = { green: "Acceptable or better", amber: "Below acceptable", red: "Below minimum" };

/** Plain label for a pass rate, distinguishing "on target" from "acceptable". */
export function bandLabel(passRate: number, b: DQBands): string {
  const s = bandStatus(passRate, b);
  return s === "green" && passRate >= b.target ? "On target" : BAND_LABEL[s];
}

export const ruleBands = (r: DQRule): DQBands => ({ target: r.target, acceptable: r.acceptable, minimum: r.threshold });

/** Bands for one rule on one CDE: the CDE's agreed minimum (tolerance) and any CDE-level target or acceptable level. */
export const linkBands = (r: DQRule, l: DQRuleLink): DQBands => ({ target: l.target ?? r.target, acceptable: l.acceptable ?? r.acceptable, minimum: l.tolerance });

/** Bands are in order when minimum <= acceptable <= target. */
export const bandsInOrder = (b: DQBands): boolean => b.minimum <= b.acceptable && b.acceptable <= b.target;

export const isTechnical = (r: DQRule): boolean => r.kind === "technical";
export const businessRules = (m: ModelState): DQRule[] => m.dqRules.filter((r) => !isTechnical(r));
export const technicalRules = (m: ModelState): DQRule[] => m.dqRules.filter(isTechnical);
export const technicalRulesFor = (m: ModelState, businessRuleId: string): DQRule[] => m.dqRules.filter((r) => isTechnical(r) && r.implementsRuleId === businessRuleId);

export interface Rollup { passRate: number; rolledUp: boolean; from: DQRule[]; weakest: DQRule | null }

/**
 * Result of a business rule. With technical rules implementing it, the business result is the weakest of
 * them (the business rule holds only where every implementation holds); otherwise its own measured result.
 */
export function rollup(m: ModelState, r: DQRule): Rollup {
  if (isTechnical(r)) return { passRate: r.passRate, rolledUp: false, from: [], weakest: null };
  const from = technicalRulesFor(m, r.id);
  if (!from.length) return { passRate: r.passRate, rolledUp: false, from, weakest: null };
  const weakest = from.reduce((a, b) => (b.passRate < a.passRate ? b : a));
  return { passRate: weakest.passRate, rolledUp: true, from, weakest };
}

export const effectivePassRate = (m: ModelState, r: DQRule): number => rollup(m, r).passRate;

export interface BandSummary { green: number; amber: number; red: number; onTarget: number; total: number }

export interface StakesPass { rate: number | null; results: number; red: number }

/**
 * Pass rate over business-rule-to-CDE results, split by whether the CDE feeds a report for the board, a regulator
 * or outsiders (from the certified reports register; without one, from the reports named on the CDE) or only
 * operational use. A red result on board or external data matters more than the same number on a stock screen.
 */
export function passRateByStakes(m: ModelState): { external: StakesPass; operational: StakesPass } {
  const reports = m.reports ?? [];
  const ext = new Set(reports.length
    ? reports.filter((r) => r.audience === "board" || r.audience === "regulator" || r.audience === "external").flatMap((r) => r.cdeIds)
    : m.cdes.filter((c) => c.regulatoryReports.length).map((c) => c.id));
  const acc = { external: { sum: 0, n: 0, red: 0 }, operational: { sum: 0, n: 0, red: 0 } };
  for (const r of businessRules(m)) {
    const p = effectivePassRate(m, r);
    for (const l of r.links) {
      if (!m.cdes.some((c) => c.id === l.cdeId)) continue;
      const a = ext.has(l.cdeId) ? acc.external : acc.operational;
      a.sum += p; a.n++;
      if (bandStatus(p, linkBands(r, l)) === "red") a.red++;
    }
  }
  const out = (a: { sum: number; n: number; red: number }): StakesPass => ({ rate: a.n ? Math.round((a.sum / a.n) * 10) / 10 : null, results: a.n, red: a.red });
  return { external: out(acc.external), operational: out(acc.operational) };
}

/** Green / amber / red count over every business-rule-to-CDE link, using rolled-up results. */
export function bandSummary(m: ModelState): BandSummary {
  const out: BandSummary = { green: 0, amber: 0, red: 0, onTarget: 0, total: 0 };
  for (const r of businessRules(m)) {
    const p = effectivePassRate(m, r);
    for (const l of r.links) {
      if (!m.cdes.some((c) => c.id === l.cdeId)) continue;
      const b = linkBands(r, l);
      out[bandStatus(p, b)]++;
      if (p >= b.target) out.onTarget++;
      out.total++;
    }
  }
  return out;
}

/** Fills the fields added with bands and the business / technical split, for rules saved before them. */
export function normalizeDqRule(raw: DQRule): DQRule {
  const r = raw as Partial<DQRule> & DQRule;
  const threshold = pct(r.threshold, DEFAULT_BANDS.minimum);
  const derived = bandsFromMinimum(threshold);
  const kind = r.kind === "technical" ? "technical" : "business";
  const out: DQRule = {
    ...r,
    kind,
    threshold,
    target: pct(r.target, derived.target),
    acceptable: pct(r.acceptable, derived.acceptable),
    passRate: pct(r.passRate, 100),
    links: Array.isArray(r.links) ? r.links : [],
    check: typeof r.check === "string" ? r.check : "",
    remediation: typeof r.remediation === "string" ? r.remediation : "",
  };
  return out;
}

export interface RuleSplitFinding { key: string; rule: DQRule; problem: "no-owner" | "no-implements" | "implements-missing" | "implements-technical" | "no-expression" | "no-system" | "no-tech-owner" | "has-links" | "bands-order" | "cde-bands-order"; cdeId?: string }

/** Gaps in the business / technical split and in the threshold bands. */
export function ruleSplitFindings(m: ModelState): RuleSplitFinding[] {
  const out: RuleSplitFinding[] = [];
  const add = (rule: DQRule, problem: RuleSplitFinding["problem"], cdeId?: string) => out.push({ key: `${problem}:${rule.id}${cdeId ? `:${cdeId}` : ""}`, rule, problem, ...(cdeId ? { cdeId } : {}) });
  for (const r of m.dqRules) {
    if (!bandsInOrder(ruleBands(r))) add(r, "bands-order");
    if (isTechnical(r)) {
      const target = m.dqRules.find((x) => x.id === r.implementsRuleId);
      if (!r.implementsRuleId) add(r, "no-implements");
      else if (!target) add(r, "implements-missing");
      else if (isTechnical(target)) add(r, "implements-technical");
      if (!r.expression?.trim()) add(r, "no-expression");
      if (!r.systemId || !m.systems.some((s) => s.id === r.systemId)) add(r, "no-system");
      if (!r.technicalOwnerRoleId || !m.roles.some((x) => x.id === r.technicalOwnerRoleId)) add(r, "no-tech-owner");
      if (r.links.length) add(r, "has-links");
    } else {
      if (!r.ownerRoleId || !m.roles.some((x) => x.id === r.ownerRoleId)) add(r, "no-owner");
      for (const l of r.links) if (!bandsInOrder(linkBands(r, l))) add(r, "cde-bands-order", l.cdeId);
    }
  }
  return out;
}

/** Collision-free id for a new rule. */
export const newRuleId = (prefix: string): string => newId(prefix);

/** Removes a rule, unlinks technical rules that implemented it and drops it from DQ issues that cited it. */
export function deleteDqRule(m: ModelState, ruleId: string): void {
  m.dqRules = m.dqRules.filter((r) => r.id !== ruleId).map((r) => {
    if (r.implementsRuleId !== ruleId) return r;
    const { implementsRuleId: _drop, ...rest } = r;
    return rest;
  });
  for (const i of m.dqIssues) if (i.ruleIds?.includes(ruleId)) i.ruleIds = i.ruleIds.filter((x) => x !== ruleId);
}

/** A new business rule with the default bands. */
export function newBusinessRule(m: ModelState): DQRule {
  return { id: newRuleId("rule"), kind: "business", name: "New business rule", dimension: "Completeness", check: "Describe in business language what good data means here.", threshold: DEFAULT_BANDS.minimum, target: DEFAULT_BANDS.target, acceptable: DEFAULT_BANDS.acceptable, passRate: 100, links: [], remediation: "Describe the remediation.", ownerRoleId: m.cdes[0]?.ownerRoleId ?? null };
}

/** A new technical rule implementing a business rule (the first one when none is given), with its bands. */
export function newTechnicalRule(m: ModelState, implementsRuleId?: string): DQRule {
  const biz = m.dqRules.find((r) => r.id === implementsRuleId) ?? businessRules(m)[0];
  return {
    id: newRuleId("trule"), kind: "technical", name: "New technical rule", dimension: biz?.dimension ?? "Completeness", check: biz ? `Implements "${biz.name}".` : "",
    threshold: biz?.threshold ?? DEFAULT_BANDS.minimum, target: biz?.target ?? DEFAULT_BANDS.target, acceptable: biz?.acceptable ?? DEFAULT_BANDS.acceptable,
    passRate: 100, links: [], remediation: "Describe the technical fix.", expression: "", field: "",
    ...(biz ? { implementsRuleId: biz.id } : {}), ...(m.systems[0] ? { systemId: m.systems[0].id } : {}), technicalOwnerRoleId: m.systems[0]?.custodianRoleId ?? null,
  };
}

export const RULE_SPLIT_TEXT: Record<RuleSplitFinding["problem"], string> = {
  "no-owner": "no business owner",
  "no-implements": "does not say which business rule it implements",
  "implements-missing": "implements a business rule that no longer exists",
  "implements-technical": "points to another technical rule instead of a business rule",
  "no-expression": "no rule expression",
  "no-system": "no system",
  "no-tech-owner": "no technical owner",
  "has-links": "technical rules take their CDEs from the business rule; remove the direct links",
  "bands-order": "levels out of order (minimum ≤ acceptable ≤ target)",
  "cde-bands-order": "CDE levels out of order (minimum ≤ acceptable ≤ target)",
};

/* ---------- DQ scorecard ---------- */

export interface DimensionScore { dimension: DQDimension; rules: number; passRate: number; threshold: number; breaches: number }

/** Average pass rate (business rules, technical results rolled up) and minimum per DQ dimension, with the number of CDE-level breaches. */
export function dimensionScorecard(m: ModelState): DimensionScore[] {
  const br = ruleBreaches(m);
  const biz = businessRules(m);
  const dims = Array.from(new Set(biz.map((r) => r.dimension)));
  return dims.map((dimension) => {
    const rs = biz.filter((r) => r.dimension === dimension);
    const avg = (xs: number[]) => Math.round((xs.reduce((a, b) => a + b, 0) / (xs.length || 1)) * 10) / 10;
    return { dimension, rules: rs.length, passRate: avg(rs.map((r) => effectivePassRate(m, r))), threshold: avg(rs.map((r) => r.threshold)), breaches: br.filter((b) => b.rule.dimension === dimension).length };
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

export interface RuleBreach { rule: DQRule; cde: DataElement; tolerance: number; passRate: number }

/** Business rule/CDE links whose latest (rolled-up) pass rate is below the minimum agreed for that CDE: the red band. */
export function ruleBreaches(m: ModelState): RuleBreach[] {
  const out: RuleBreach[] = [];
  for (const rule of businessRules(m)) {
    const passRate = effectivePassRate(m, rule);
    for (const l of rule.links) {
      const cde = m.cdes.find((c) => c.id === l.cdeId);
      if (cde && passRate < l.tolerance) out.push({ rule, cde, tolerance: l.tolerance, passRate });
    }
  }
  return out;
}

export type ToleranceFinding =
  | { kind: "loosened"; rule: DQRule; cde: DataElement; tolerance: number }
  | { kind: "conflict"; cde: DataElement; dimension: DQDimension; tolerances: number[]; ruleIds: string[] }
  | { kind: "inverted"; rule: DQRule; cde: DataElement; bands: DQBands };

/**
 * Tolerance consistency: a CDE link looser than the library threshold of its rule, a CDE whose
 * minimum / acceptable / target levels are out of order, or one CDE carrying different tolerances for the same dimension.
 */
export function toleranceFindings(m: ModelState): ToleranceFinding[] {
  const out: ToleranceFinding[] = [];
  for (const rule of m.dqRules) for (const l of rule.links) {
    const cde = m.cdes.find((c) => c.id === l.cdeId);
    if (cde && l.tolerance < rule.threshold) out.push({ kind: "loosened", rule, cde, tolerance: l.tolerance });
    // The CDE's levels must stay in order: minimum <= acceptable <= target. A minimum above the acceptable level
    // (or an acceptable level above the target) leaves no amber band and flips green and red.
    const b = linkBands(rule, l);
    if (cde && !bandsInOrder(b)) out.push({ kind: "inverted", rule, cde, bands: b });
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
  const p = (r: DQRule) => effectivePassRate(m, r);
  const sorted = [...rules].sort((a, b) => Number(p(a) >= tol(a)) - Number(p(b) >= tol(b)));
  const text = sorted.map((r) => `${r.name} (${r.dimension}, pass ${p(r)}% vs minimum ${tol(r)}%): ${r.remediation}`).join("\n");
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
  "Heuristic screen only. The disparate-impact ratio and the 0.8 (four-fifths) rule of thumb flag datasets for examination; they do not prove or rule out discrimination and are not on their own sufficient for legal or regulatory compliance (for example under EU AI Act Art. 10 or Art. 26(4)).";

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
