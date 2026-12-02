/**
 * Delivery checks: a checklist item is Done, and an output is Approved, only when every "done when" point is ticked
 * and every deliverable has evidence linked. Without that, the item counts as in progress / draft.
 */
import type { ActivityStatus } from "../practice";
import { guideFor, needsDeliveryCheck } from "../item-guides";
import type { ArtefactStatus, EvidenceKind, EvidenceLink, ItemDelivery, ModelState } from "../types";

export const NOTE_MIN = 15;
export const NOTE_MAX = 300;
export const URL_MAX = 500;

export const EVIDENCE_KIND_LABELS: Record<EvidenceKind, string> = {
  "dq-rule": "Quality rule",
  kpi: "KPI",
  control: "Control",
  cde: "Critical data element",
  term: "Glossary term",
  process: "Process",
  workflow: "Workflow",
  system: "System",
  "ai-rule": "AI data rule",
  "ai-dataset": "AI dataset",
  body: "Governance body",
  role: "Role",
  "decision-right": "Decision right",
  "ethics-review": "Ethics review",
  url: "Document link (web address)",
  note: "Written note",
};

/** Order shown in the picker; records in the model first, then link and note. */
export const EVIDENCE_KIND_ORDER = Object.keys(EVIDENCE_KIND_LABELS) as EvidenceKind[];
export const isRecordKind = (k: EvidenceKind) => k !== "url" && k !== "note";

export interface EvidenceOption { id: string; label: string }

export function recordOptions(m: ModelState, kind: EvidenceKind): EvidenceOption[] {
  switch (kind) {
    case "dq-rule": return (m.dqRules ?? []).map((x) => ({ id: x.id, label: x.name }));
    case "kpi": return (m.kpis ?? []).map((x) => ({ id: x.id, label: x.name }));
    case "control": return (m.controls ?? []).map((x) => ({ id: x.id, label: x.name }));
    case "cde": return (m.cdes ?? []).map((x) => ({ id: x.id, label: x.name }));
    case "term": return (m.terms ?? []).map((x) => ({ id: x.id, label: x.name }));
    case "process": return (m.processes ?? []).map((x) => ({ id: x.id, label: x.name }));
    case "workflow": return (m.workflows ?? []).map((x) => ({ id: x.id, label: x.name }));
    case "system": return (m.systems ?? []).map((x) => ({ id: x.id, label: x.name }));
    case "ai-rule": return (m.aiRules ?? []).map((x) => ({ id: x.id, label: x.source }));
    case "ai-dataset": return (m.aiDatasets ?? []).map((x) => ({ id: x.id, label: x.name }));
    case "body": return (m.bodies ?? []).map((x) => ({ id: x.id, label: x.name }));
    case "role": return (m.roles ?? []).map((x) => ({ id: x.id, label: x.name }));
    case "decision-right": return (m.decisionRights ?? []).map((x) => ({ id: x.id, label: x.decision }));
    case "ethics-review": return (m.ethicsReviews ?? []).map((x) => ({ id: x.id, label: x.title }));
    default: return [];
  }
}

function isHttpUrl(s: string): boolean {
  try {
    const u = new URL(s);
    return (u.protocol === "https:" || u.protocol === "http:") && u.hostname.includes(".");
  } catch { return false; }
}

/** Returns a plain-language problem, or null when the evidence is usable. */
export function validateEvidence(m: ModelState, link: EvidenceLink | null | undefined): string | null {
  if (!link) return "Nothing linked yet.";
  const ref = (link.ref ?? "").trim();
  if (link.kind === "note") {
    if (ref.length < NOTE_MIN) return `Write at least ${NOTE_MIN} characters so the note says what exists and where.`;
    if (ref.length > NOTE_MAX) return `Keep the note under ${NOTE_MAX} characters.`;
    return null;
  }
  if (link.kind === "url") {
    if (ref.length > URL_MAX) return "That web address is too long.";
    if (!isHttpUrl(ref)) return "Enter a full web address that starts with https:// or http://.";
    return null;
  }
  if (!ref) return "Choose a record.";
  if (!recordOptions(m, link.kind).some((o) => o.id === ref)) return "That record no longer exists in the model.";
  return null;
}

export function evidenceLabel(m: ModelState, link: EvidenceLink): string {
  if (link.kind === "note") return link.ref;
  if (link.kind === "url") return link.ref;
  return recordOptions(m, link.kind).find((o) => o.id === link.ref)?.label ?? "Missing record";
}

export interface DeliveryState {
  criteriaTotal: number;
  criteriaDone: number;
  evidenceTotal: number;
  /** Deliverables with valid evidence. */
  evidenceDone: number;
  /** Problem per deliverable (null when fine). */
  slotProblems: (string | null)[];
  verified: boolean;
}

export function deliveryState(m: ModelState, id: string): DeliveryState {
  const g = guideFor(id);
  if (!g || !needsDeliveryCheck(id)) return { criteriaTotal: 0, criteriaDone: 0, evidenceTotal: 0, evidenceDone: 0, slotProblems: [], verified: true };
  const d = (m.delivery ?? {})[id];
  const ticked = new Set((d?.criteria ?? []).filter((i) => i >= 0 && i < g.done.length));
  const slotProblems = g.deliverables.map((_, i) => validateEvidence(m, d?.evidence?.[String(i)]));
  const evidenceDone = slotProblems.filter((p) => p === null).length;
  return {
    criteriaTotal: g.done.length,
    criteriaDone: ticked.size,
    evidenceTotal: g.deliverables.length,
    evidenceDone,
    slotProblems,
    verified: ticked.size === g.done.length && evidenceDone === g.deliverables.length,
  };
}

export const isDelivered = (m: ModelState, id: string) => deliveryState(m, id).verified;

export type EffectiveActivity = ActivityStatus | "done_unverified";

/** The stored status, except a Done without evidence is reported as such. */
export function effectiveActivity(m: ModelState, id: string): EffectiveActivity {
  const st = (m.activityStatus ?? {})[id] ?? "not_started";
  return st === "done" && !isDelivered(m, id) ? "done_unverified" : st;
}

/** Output status as scored: an Approved output without evidence counts as a Draft. */
export function effectiveArtefact(m: ModelState, id: string): ArtefactStatus {
  const st = (m.artefacts ?? {})[id] ?? "Missing";
  return st === "Approved" && !isDelivered(m, id) ? "Draft" : st;
}

export const artefactApprovedWithoutEvidence = (m: ModelState, id: string) =>
  ((m.artefacts ?? {})[id] ?? "Missing") === "Approved" && !isDelivered(m, id);

/** How many items are marked Done/Approved but still lack evidence. */
export function unverifiedCounts(m: ModelState, activityIds: string[], artefactIds: string[]) {
  return {
    activities: activityIds.filter((id) => effectiveActivity(m, id) === "done_unverified").length,
    artefacts: artefactIds.filter((id) => artefactApprovedWithoutEvidence(m, id)).length,
  };
}

// ---- mutations (call inside store.edit on the draft model)

function ensure(m: ModelState, id: string): ItemDelivery {
  if (!m.delivery) m.delivery = {};
  if (!m.delivery[id]) m.delivery[id] = { criteria: [], evidence: {} };
  return m.delivery[id]!;
}

/** If the item was verified and an edit un-verifies it, drop Done to In progress and Approved to Draft. */
function reconcile(m: ModelState, id: string, wasVerified: boolean) {
  if (!wasVerified || isDelivered(m, id)) return;
  if ((m.activityStatus ?? {})[id] === "done") m.activityStatus[id] = "in_progress";
  if ((m.artefacts ?? {})[id] === "Approved") m.artefacts[id] = "Draft";
}

export function setCriterion(m: ModelState, id: string, index: number, checked: boolean) {
  const was = isDelivered(m, id);
  const d = ensure(m, id);
  const set = new Set(d.criteria);
  if (checked) set.add(index); else set.delete(index);
  d.criteria = [...set].sort((a, b) => a - b);
  reconcile(m, id, was);
}

export function setEvidence(m: ModelState, id: string, slot: number, link: EvidenceLink | null) {
  const was = isDelivered(m, id);
  const d = ensure(m, id);
  if (link) d.evidence[String(slot)] = { kind: link.kind, ref: link.ref.trim() };
  else delete d.evidence[String(slot)];
  reconcile(m, id, was);
}

export interface StatusResult { ok: boolean; reason?: string }

function blockedReason(m: ModelState, id: string): string {
  const s = deliveryState(m, id);
  const parts: string[] = [];
  if (s.criteriaDone < s.criteriaTotal) parts.push(`tick the done-when points (${s.criteriaDone}/${s.criteriaTotal})`);
  if (s.evidenceDone < s.evidenceTotal) parts.push(`link evidence (${s.evidenceDone}/${s.evidenceTotal})`);
  return `Not yet: ${parts.join(" and ")}.`;
}

/** Sets a checklist status. Done is refused (and the item set to In progress) until it is delivered. */
export function requestActivityStatus(m: ModelState, id: string, status: ActivityStatus): StatusResult {
  if (!m.activityStatus) m.activityStatus = {};
  if (status === "done" && !isDelivered(m, id)) {
    if ((m.activityStatus[id] ?? "not_started") === "not_started") m.activityStatus[id] = "in_progress";
    return { ok: false, reason: blockedReason(m, id) };
  }
  m.activityStatus[id] = status;
  return { ok: true };
}

/** Sets an output status. Approved is refused (and the output set to Draft) until it is delivered. */
export function requestArtefactStatus(m: ModelState, id: string, status: ArtefactStatus): StatusResult {
  if (!m.artefacts) m.artefacts = {};
  if (status === "Approved" && !isDelivered(m, id)) {
    if ((m.artefacts[id] ?? "Missing") === "Missing") m.artefacts[id] = "Draft";
    return { ok: false, reason: blockedReason(m, id) };
  }
  m.artefacts[id] = status;
  return { ok: true };
}

/** Test and demo helper: tick every point and link a note to every deliverable of an item. */
export function deliverFully(m: ModelState, id: string, note = "Evidence recorded in the programme folder for this item.") {
  const g = guideFor(id);
  if (!g) return;
  g.done.forEach((_, i) => setCriterion(m, id, i, true));
  g.deliverables.forEach((_, i) => setEvidence(m, id, i, { kind: "note", ref: note }));
}
