import type { AiPermission, AiRule, AiTool, Classification, DataSensitivity, Kpi, ModelState, Severity, Control } from "../types";
import { AI_RULES, AI_TOOLS } from "../seed-ai-rules";
import { DEPLOYER_DUTIES } from "../types";

/** The deployer duties that apply to a rule: the Art. 26 duties always, the Art. 27 impact assessment only when it applies. */
export const deployerDutiesFor = (r: Pick<AiRule, "friaApplies">) => DEPLOYER_DUTIES.filter((d) => d.id !== "fria" || r.friaApplies === true);
import { getRole, needsPerson } from "./helpers";
import { newId } from "./ids";

/** A rule counts as current when it was reviewed within this many days. */
export const REVIEW_DAYS = 365;
const DAY = 86400000;

export const today = () => new Date().toISOString().slice(0, 10);

export type AiGapKind = "owner" | "decision" | "personal_allowed" | "confidential_allowed" | "conditions" | "tools" | "logging" | "review" | "high_risk" | "no_cdes" | "tool_dpa" | "tool_training" | "deployer_duties";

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

export const SOURCE_MAX = 80;
export const CONDITIONS_MAX = 400;
export const NOTES_MAX = 400;
export const TOOL_NAME_MAX = 60;

/** A rule has approved tools if it points at the managed list, or still has legacy free text. */
export function hasApprovedTools(r: AiRule): boolean {
  return (r.toolIds?.length ?? 0) > 0 || Boolean(r.tools?.trim());
}

export type AiRuleField = "source" | "ownerRoleId" | "sensitivity" | "permission" | "aiActRisk" | "purpose" | "toolIds" | "conditions" | "logged" | "reviewed" | "notes" | "systemId" | "actRole";
export type AiRuleErrors = Partial<Record<AiRuleField, string>>;

/** Inline validation for the rule form. Empty object means the rule may be saved. */
export function validateAiRule(m: ModelState, r: AiRule, now = Date.now()): AiRuleErrors {
  const e: AiRuleErrors = {};
  const source = r.source.trim();
  if (!source) e.source = "Name the data source.";
  else if (source.length > SOURCE_MAX) e.source = `Keep the name under ${SOURCE_MAX} characters.`;
  if (!r.ownerRoleId) e.ownerRoleId = "Pick who owns this decision.";
  else if (!getRole(m, r.ownerRoleId)) e.ownerRoleId = "That role is no longer in the model. Pick another.";
  else if (r.aiActRisk === "high-risk" && needsPerson(getRole(m, r.ownerRoleId))) {
    e.ownerRoleId = "High-risk use needs a named person in the owner role.";
  }
  if (!r.sensitivity) e.sensitivity = "Pick how sensitive this data is.";
  if (r.permission == null) e.permission = "Choose what AI tools may do with this data.";
  if (r.aiActRisk == null) e.aiActRisk = "Pick an EU AI Act risk band, or Minimal for everyday low-risk use.";
  if (r.aiActRisk === "prohibited" && r.permission && r.permission !== "Not allowed") {
    e.permission = "A prohibited use cannot be allowed. Set the decision to Not allowed.";
  }
  if (r.sensitivity === "Personal data" && r.permission === "Allowed") {
    e.permission = "Personal data cannot be simply Allowed. Choose Allowed if anonymised or Internal AI tools only, and say how you protect it.";
  }
  const needsConditions = r.permission === "Allowed if anonymised"
    || (r.permission === "Internal AI tools only" && r.sensitivity === "Personal data")
    || (r.sensitivity === "Personal data" && r.permission === "Allowed");
  if (needsConditions && !r.conditions.trim()) {
    e.conditions = "Say how this data is protected (for example, which fields you remove).";
  }
  if (r.conditions.length > CONDITIONS_MAX) e.conditions = `Keep this under ${CONDITIONS_MAX} characters.`;
  if (r.aiActRisk === "high-risk") {
    if (!r.logged) e.logged = "High-risk use needs logging of prompts and outputs.";
    if (!r.ownerRoleId || ownerMissing(m, r)) e.ownerRoleId = e.ownerRoleId ?? "High-risk use needs a named owner.";
  }
  if (permits(r) && !hasApprovedTools(r)) e.toolIds = "Pick at least one approved AI tool, or set the decision to Not allowed.";
  if (r.systemId && !(m.systems ?? []).some((s) => s.id === r.systemId)) e.systemId = "That system is no longer in the catalogue.";
  if ((r.notes ?? "").length > NOTES_MAX) e.notes = `Keep notes under ${NOTES_MAX} characters.`;
  if (permits(r) && r.purpose == null) e.purpose = "Pick what this data is used for.";
  if (r.reviewed) {
    const ts = Date.parse(r.reviewed);
    if (Number.isNaN(ts)) e.reviewed = "Use a valid date.";
    else if (ts > now + DAY) e.reviewed = "Last reviewed cannot be in the future.";
  }
  const tools = m.aiTools ?? [];
  for (const id of r.toolIds ?? []) {
    if (!tools.some((t) => t.id === id)) {
      e.toolIds = "An approved tool on this rule is no longer on the list. Pick again.";
      break;
    }
  }
  return e;
}

export function isAiRuleValid(m: ModelState, r: AiRule, now = Date.now()): boolean {
  return Object.keys(validateAiRule(m, r, now)).length === 0;
}

function slugTool(name: string): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
  return `tool-${slug || "tool"}`;
}

/** Split a legacy free-text tool list into names. */
export function parseToolNames(text: string): string[] {
  return text.split(/[,;/]+/).map((s) => s.replace(/\(internal pilot\)/i, "").trim()).filter(Boolean);
}

export function findToolByName(tools: AiTool[], name: string): AiTool | undefined {
  const n = name.trim().toLowerCase();
  if (!n) return undefined;
  return tools.find((t) => t.name.toLowerCase() === n)
    ?? tools.find((t) => n.includes(t.name.toLowerCase()) || t.name.toLowerCase().includes(n));
}

/** Add a named tool to the managed list if it is not already there. Returns the id, or null if the name is empty. */
export function ensureAiTool(m: ModelState, name: string): string | null {
  const trimmed = name.trim().slice(0, TOOL_NAME_MAX);
  if (!trimmed) return null;
  m.aiTools ??= [];
  const found = findToolByName(m.aiTools, trimmed);
  if (found) return found.id;
  let id = slugTool(trimmed);
  let n = 2;
  while (m.aiTools.some((t) => t.id === id)) { id = `${slugTool(trimmed)}-${n}`; n += 1; }
  m.aiTools.push({ id, name: trimmed });
  return id;
}

export function toolNamesFor(m: ModelState, r: AiRule): string {
  const tools = m.aiTools ?? [];
  const fromIds = (r.toolIds ?? []).map((id) => tools.find((t) => t.id === id)?.name).filter((x): x is string => Boolean(x));
  if (fromIds.length) return fromIds.join(", ");
  return (r.tools ?? "").trim();
}

export function syncRuleToolsText(m: ModelState, r: AiRule): void {
  r.tools = toolNamesFor(m, r);
}

/**
 * Fill new fields on a saved model without changing rule decisions.
 * Returns the same object when nothing needs updating.
 */
export function normalizeAiModel(old: ModelState): ModelState {
  const rules = Array.isArray(old.aiRules) ? old.aiRules : [];
  const complete = Array.isArray(old.aiTools)
    && rules.every((r) => Array.isArray(r.toolIds) && "aiActRisk" in r && "purpose" in r && "actRole" in r && Array.isArray(r.cdeIds) && typeof r.notes === "string")
    && rules.every((r) => (r.cdeIds ?? []).every((id) => (old.cdes ?? []).some((c) => c.id === id)));
  if (complete) return old;
  const tools = [...(old.aiTools ?? [])];
  const next: ModelState = { ...old, aiRules: rules.map((r) => ({ ...r })), aiTools: tools };
  if (tools.length === 0 && next.kind !== "own" && rules.length) {
    next.aiTools = structuredClone(AI_TOOLS);
  }
  for (const r of next.aiRules) {
    if (!Array.isArray(r.toolIds)) {
      r.toolIds = [];
      for (const name of parseToolNames(r.tools ?? "")) {
        const id = ensureAiTool(next, name);
        if (id && !r.toolIds.includes(id)) r.toolIds.push(id);
      }
    } else {
      // Keep every id, including stale ones: validation reports a tool id that no longer exists.
      r.toolIds = [...r.toolIds];
    }
    if (r.purpose === undefined) r.purpose = null;
    if (r.aiActRisk === undefined) r.aiActRisk = null;
    if (r.actRole === undefined) r.actRole = null;
    if (r.notes === undefined) r.notes = "";
    if (!Array.isArray(r.cdeIds)) {
      const demo = next.kind !== "own" ? AI_RULES.find((x) => x.id === r.id) : undefined;
      r.cdeIds = demo?.cdeIds ? [...demo.cdeIds] : [];
    }
    // A data element that no longer exists in the catalogue is dropped from the rule.
    r.cdeIds = r.cdeIds.filter((id) => (next.cdes ?? []).some((c) => c.id === id));
    syncRuleToolsText(next, r);
  }
  return next;
}

/** Linked critical data element ids that still exist in the catalogue. */
export function linkedCdeIds(m: ModelState, r: AiRule): string[] {
  return (r.cdeIds ?? []).filter((id) => m.cdes.some((c) => c.id === id));
}

/** Take a deleted critical data element out of every AI rule that names it. */
export function removeCdeLinksFromAiRules(m: ModelState, cdeId: string): void {
  for (const r of m.aiRules ?? []) {
    if ((r.cdeIds ?? []).includes(cdeId)) r.cdeIds = (r.cdeIds ?? []).filter((id) => id !== cdeId);
  }
}

/** AI rules that name this critical data element. */
export function aiRulesForCde(m: ModelState, cdeId: string): AiRule[] {
  return (m.aiRules ?? []).filter((r) => (r.cdeIds ?? []).includes(cdeId));
}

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

/** Suggested sensitivity for a source that lives in a catalogue system. Personal data is never guessed. */
export function sensitivityForClassification(c: Classification): DataSensitivity {
  return c === "Restricted" ? "Confidential" : c;
}

/** The owner role is missing, deleted or has nobody in it. */
export function ownerMissing(m: ModelState, r: AiRule): "none" | "vacant" | null {
  if (!r.ownerRoleId || !getRole(m, r.ownerRoleId)) return "none";
  return needsPerson(getRole(m, r.ownerRoleId)) ? "vacant" : null;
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
    if (r.sensitivity === "Confidential" && r.permission === "Allowed") add({ kind: "confidential_allowed", severity: "high", title: "Confidential data allowed in any AI tool",
      fix: "Confidential data should stay in AI tools the company controls. Change the decision to Internal AI tools only, then write the conditions.", fixLabel: "Limit to internal tools", action: { kind: "setPermission", permission: "Internal AI tools only" } });
    if ((r.permission === "Allowed if anonymised" || (r.permission === "Internal AI tools only" && sensitive(r.sensitivity))) && !r.conditions.trim()) add({ kind: "conditions", severity: "medium", title: "Conditions not written down",
      fix: "Write in Conditions which uses are allowed and which identifying fields must be kept out.", fixLabel: "Add conditions", action: { kind: "edit" } });
    if (permits(r) && !hasApprovedTools(r)) add({ kind: "tools", severity: "medium", title: "No approved AI tools listed",
      fix: "List the AI tools people may use with this data.", fixLabel: "List tools", action: { kind: "edit" } });
    if (permits(r) && sensitive(r.sensitivity) && linkedCdeIds(m, r).length === 0) add({ kind: "no_cdes", severity: "medium", title: "No critical data elements linked",
      fix: "Open the rule and tick the critical data elements it covers, so owners can see which AI rules apply to their data. If none fits yet, add the data element in the Catalogue first.", fixLabel: "Link data elements", action: { kind: "edit" } });
    if (permits(r) && sensitive(r.sensitivity) && !r.logged) add({ kind: "logging", severity: "medium", title: "Prompts and outputs are not logged",
      fix: "Switch logging on so you can check later what was shared.", fixLabel: "Switch logging on", action: { kind: "logOn" } });
    if (r.aiActRisk === "high-risk" && (ownerMissing(m, r) || !r.logged)) add({ kind: "high_risk", severity: "high", title: "High-risk use is missing logging or a named owner",
      fix: "Name the owner and switch logging on before this use continues.", fixLabel: "Complete the rule", action: { kind: "edit" } });
    if (permits(r) && sensitive(r.sensitivity)) {
      const tools = (r.toolIds ?? []).map((id) => (m.aiTools ?? []).find((t) => t.id === id)).filter((t): t is AiTool => Boolean(t));
      const noDpa = tools.filter((t) => t.dpa !== "signed");
      if (noDpa.length) add({ kind: "tool_dpa", severity: "high", title: `No signed data processing agreement for ${noDpa.map((t) => t.name).join(", ")}`,
        fix: `${r.sensitivity} goes to a tool without a signed data processing agreement. Sign one with the vendor, or remove the tool from this rule until it is signed.`, fixLabel: "Review the tools", action: { kind: "edit" } });
      const trains = tools.filter((t) => t.training !== "no");
      if (trains.length) add({ kind: "tool_training", severity: "medium", title: `Vendor of ${trains.map((t) => t.name).join(", ")} may train on this data`,
        fix: "Check the vendor terms. Use the tool for this data only where training on your inputs is switched off by contract.", fixLabel: "Review the tools", action: { kind: "edit" } });
    }
    if (permits(r) && r.aiActRisk === "high-risk" && (r.actRole === "deployer" || r.actRole === "both")) {
      const done = new Set(r.duties ?? []);
      const duties = deployerDutiesFor(r);
      const open = duties.filter((d) => !done.has(d.id));
      if (open.length) add({ kind: "deployer_duties", severity: "high", title: `${open.length} of ${duties.length} deployer duties not confirmed`,
        fix: `Confirm the EU AI Act duties for this high-risk use: ${open.map((d) => `${d.label.charAt(0).toLowerCase() + d.label.slice(1)} (${d.ref})`).join("; ")}.`, fixLabel: "Confirm the duties", action: { kind: "edit" } });
    }
    // A rule with no decision has nothing to review yet: "No decision yet" covers it, and "Mark reviewed today" would hide it.
    if (r.permission !== null && reviewOverdue(r, now)) {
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
  return { id: newId("air"), source: "New source", systemId: null, cdeIds: [], ownerRoleId: null, sensitivity: "Internal", permission: null, tools: "", toolIds: [], purpose: null, aiActRisk: null, actRole: null, conditions: "", notes: "", logged: false, reviewed: null };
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
    m.aiRules.push({ ...newAiRule(), id: newId("air"), source });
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
