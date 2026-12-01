import type { AiPermission, AiRule, DataSensitivity, Kpi, ModelState, Severity, Control } from "../types";
import { getRole, isVacant } from "./helpers";

/** A rule counts as current when it was reviewed within this many days. */
export const REVIEW_DAYS = 365;
const DAY = 86400000;

export const today = () => new Date().toISOString().slice(0, 10);

export type AiGapKind = "owner" | "decision" | "personal_allowed" | "conditions" | "tools" | "logging" | "review";

/** What the Fix button does for a gap. "edit" opens the rule so the person can decide. */
export type AiGapAction =
  | { kind: "edit" }
  | { kind: "markReviewed" }
  | { kind: "logOn" }
  | { kind: "setPermission"; permission: AiPermission };

export interface AiGap {
  id: string;
  ruleId: string;
  kind: AiGapKind;
  severity: Severity;
  source: string;
  title: string;
  fix: string;
  fixLabel: string;
  action: AiGapAction;
}

export const permits = (r: AiRule) => r.permission !== null && r.permission !== "Not allowed";
const sensitive = (s: DataSensitivity) => s === "Confidential" || s === "Personal data";

/** Whole days since the last review, or null when never reviewed. */
export function daysSinceReview(r: AiRule, now = Date.now()): number | null {
  if (!r.reviewed) return null;
  const t = Date.parse(r.reviewed);
  return Number.isNaN(t) ? null : Math.floor((now - t) / DAY);
}

export function reviewOverdue(r: AiRule, now = Date.now()): boolean {
  const d = daysSinceReview(r, now);
  return d === null || d > REVIEW_DAYS;
}

/** The owner role is missing, deleted or has nobody in it. */
export function ownerMissing(m: ModelState, r: AiRule): "none" | "vacant" | null {
  if (!r.ownerRoleId || !getRole(m, r.ownerRoleId)) return "none";
  return isVacant(getRole(m, r.ownerRoleId)) ? "vacant" : null;
}

export function aiRuleGaps(m: ModelState, now = Date.now()): AiGap[] {
  const out: AiGap[] = [];
  for (const r of m.aiRules ?? []) {
    const add = (g: Omit<AiGap, "id" | "ruleId" | "source">) => out.push({ ...g, id: `${r.id}:${g.kind}`, ruleId: r.id, source: r.source });
    const own = ownerMissing(m, r);
    if (own) add({ kind: "owner", severity: sensitive(r.sensitivity) ? "high" : "medium",
      title: own === "vacant" ? "Owner role has nobody in it" : "No owner",
      fix: own === "vacant" ? "Fill the role on the Operating model page, or pick another owner." : "Pick the person who decides how AI may use this data.",
      fixLabel: "Pick an owner", action: { kind: "edit" } });
    if (r.permission === null) add({ kind: "decision", severity: "high", title: "No decision yet",
      fix: "Choose what AI tools may do with this data. If unsure, start with Not allowed.", fixLabel: "Decide", action: { kind: "edit" } });
    if (r.sensitivity === "Personal data" && r.permission === "Allowed") add({ kind: "personal_allowed", severity: "high", title: "Personal data allowed with no anonymisation",
      fix: "Change the decision to Allowed if anonymised, then say how in Conditions.", fixLabel: "Require anonymising", action: { kind: "setPermission", permission: "Allowed if anonymised" } });
    if ((r.permission === "Allowed if anonymised" || (r.permission === "Internal AI tools only" && r.sensitivity === "Personal data")) && !r.conditions.trim()) add({ kind: "conditions", severity: "medium", title: "Conditions not written down",
      fix: "Write in Conditions which uses are allowed and which identifying fields must be kept out.", fixLabel: "Add conditions", action: { kind: "edit" } });
    if (permits(r) && !r.tools.trim()) add({ kind: "tools", severity: "medium", title: "No approved AI tools listed",
      fix: "List the AI tools people may use with this data.", fixLabel: "List tools", action: { kind: "edit" } });
    if (permits(r) && sensitive(r.sensitivity) && !r.logged) add({ kind: "logging", severity: "medium", title: "Prompts and outputs are not logged",
      fix: "Switch logging on so you can check later what was shared.", fixLabel: "Switch logging on", action: { kind: "logOn" } });
    if (reviewOverdue(r, now)) {
      const d = daysSinceReview(r, now);
      add({ kind: "review", severity: "medium", title: d === null ? "Never reviewed" : `Review overdue (${d} days)`,
        fix: "Check the decision still fits, then mark it reviewed.", fixLabel: "Mark reviewed today", action: { kind: "markReviewed" } });
    }
  }
  return out;
}

/** Apply a gap's one-click fix in place. Returns false for "edit" gaps, which need a person. */
export function applyAiGap(m: ModelState, gap: AiGap): boolean {
  const r = m.aiRules.find((x) => x.id === gap.ruleId);
  if (!r) return false;
  switch (gap.action.kind) {
    case "markReviewed": r.reviewed = today(); return true;
    case "logOn": r.logged = true; return true;
    case "setPermission": r.permission = gap.action.permission; return true;
    default: return false;
  }
}

/** Share of sources that have a working owner, a decision and a review in the last year. */
export function aiRulesCoverage(m: ModelState, now = Date.now()): number {
  const rules = m.aiRules ?? [];
  if (!rules.length) return 0;
  const ok = rules.filter((r) => !ownerMissing(m, r) && r.permission !== null && !reviewOverdue(r, now)).length;
  return Math.round((ok / rules.length) * 100);
}

export function permissionCounts(m: ModelState): Record<AiPermission | "none", number> {
  const out: Record<AiPermission | "none", number> = { Allowed: 0, "Allowed if anonymised": 0, "Internal AI tools only": 0, "Not allowed": 0, none: 0 };
  for (const r of m.aiRules ?? []) out[r.permission ?? "none"] += 1;
  return out;
}

export function newAiRule(): AiRule {
  return { id: `air-${Date.now()}`, source: "New source", systemId: null, ownerRoleId: null, sensitivity: "Internal", permission: null, tools: "", conditions: "", logged: false, reviewed: null };
}

export function removeAiRuleFrom(m: ModelState, id: string): void {
  m.aiRules = (m.aiRules ?? []).filter((r) => r.id !== id);
}

/** First column if the paste is a CSV whose header starts with Source; otherwise each line is a full name (commas allowed). */
function firstCsvCell(line: string): string {
  const q = line.match(/^"((?:[^"]|"")*)"/);
  if (q) return q[1]!.replace(/""/g, '"');
  return line.split(",")[0] ?? "";
}

/** Add one rule per new source name. Returns how many were added. Skips blanks and names already on the list. */
export function importAiSources(m: ModelState, raw: string): number {
  m.aiRules ??= [];
  const existing = new Set(m.aiRules.map((r) => r.source.trim().toLowerCase()));
  const lines = raw.split(/\r?\n/);
  const csv = /^(?:source|source name)\s*,/i.test(lines[0]?.trim() ?? "");
  let added = 0;
  for (const line of lines) {
    const source = (csv ? firstCsvCell(line) : line).trim();
    if (!source || /^(source|source name)$/i.test(source)) continue;
    if (existing.has(source.toLowerCase())) continue;
    existing.add(source.toLowerCase());
    m.aiRules.push({ ...newAiRule(), id: `air-${Date.now()}-${added}`, source });
    added += 1;
  }
  return added;
}

export const AI_KPI: Kpi = { id: "k-ai-rules", name: "AI data rules coverage", formula: "Sources with an owner, a decision and a review in the last 12 months / all sources", target: 90, current: 0, unit: "%", direction: "higher", metric: "ai_rules_covered", history: [30, 40, 50, 50, 60, 60] };
export const AI_CONTROL: Control = { id: "c-ai-rules", name: "AI data rules review", type: "detective", frequency: "Quarterly", ownerRoleId: "r-ai-lead", linkedProcessId: "p-ai-data" };

/** Add the coverage measure and a quarterly review control if they are missing. Returns what was added. */
export function addAiRulesTracking(m: ModelState): { kpi: boolean; control: boolean } {
  const kpi = !m.kpis.some((k) => k.id === AI_KPI.id || k.metric === "ai_rules_covered");
  if (kpi) m.kpis.push(structuredClone(AI_KPI));
  const owner = m.roles.some((r) => r.id === AI_CONTROL.ownerRoleId) ? AI_CONTROL.ownerRoleId : (m.roles[0]?.id ?? "");
  const process = m.processes.some((p) => p.id === AI_CONTROL.linkedProcessId) ? AI_CONTROL.linkedProcessId : (m.processes[0]?.id ?? "");
  const control = !m.controls.some((c) => c.id === AI_CONTROL.id) && Boolean(owner) && Boolean(process);
  if (control) m.controls.push({ ...AI_CONTROL, ownerRoleId: owner, linkedProcessId: process });
  return { kpi, control };
}

/** After a decision changes: does the rule still need conditions or approved tools written down? Same rules as the gap list. */
export function ruleNeedsDetails(m: ModelState, r: AiRule): boolean {
  return aiRuleGaps({ ...m, aiRules: [r] }).some((g) => g.kind === "conditions" || g.kind === "tools");
}
