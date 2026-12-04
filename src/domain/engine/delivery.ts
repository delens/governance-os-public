/**
 * Delivery checks: a checklist item is Done, and an output is Approved, only when every "done when" point is ticked
 * and every deliverable has evidence linked. Without that, the item counts as in progress / draft.
 */
import { PRACTICE_ACTIVITIES, type ActivityStatus } from "../practice";
import { KNOWLEDGE_AREAS } from "../knowledge";
import { OWNER_ROLES, guideShape, needsDeliveryCheck } from "../guide-shapes";
import type { ArtefactStatus, EvidenceKind, EvidenceLink, ItemDelivery, ModelState, Role } from "../types";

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
    case "dq-rule": return (m.dqRules ?? []).map((x) => ({ id: x.id, label: x.kind === "technical" ? `${x.name} (technical)` : x.name }));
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
  const g = guideShape(id);
  if (!g || !needsDeliveryCheck(id)) return { criteriaTotal: 0, criteriaDone: 0, evidenceTotal: 0, evidenceDone: 0, slotProblems: [], verified: true };
  const d = (m.delivery ?? {})[id];
  const ticked = new Set((d?.criteria ?? []).filter((i) => i >= 0 && i < g.done));
  const slotProblems = Array.from({ length: g.deliverables }, (_, i) => validateEvidence(m, d?.evidence?.[String(i)]));
  const evidenceDone = slotProblems.filter((p) => p === null).length;
  return {
    criteriaTotal: g.done,
    criteriaDone: ticked.size,
    evidenceTotal: g.deliverables,
    evidenceDone,
    slotProblems,
    verified: ticked.size === g.done && evidenceDone === g.deliverables,
  };
}

export const isDelivered = (m: ModelState, id: string) => deliveryState(m, id).verified;

export type EffectiveActivity = ActivityStatus | "done_unverified" | "awaiting_review";

const isoDay = () => new Date().toISOString().slice(0, 10);

/** Done (practice) or Approved (output) as stored, before any check. */
function submitted(m: ModelState, id: string): boolean {
  return (m.activityStatus ?? {})[id] === "done" || (m.artefacts ?? {})[id] === "Approved";
}

/** Marked Done/Approved with full evidence, but no reviewer has approved it yet. */
export function isAwaitingReview(m: ModelState, id: string): boolean {
  if (!submitted(m, id) || !isDelivered(m, id)) return false;
  return (m.delivery ?? {})[id]?.review?.state !== "approved";
}

/** Approved by a reviewer and still fully evidenced. */
export const isReviewApproved = (m: ModelState, id: string) =>
  submitted(m, id) && isDelivered(m, id) && (m.delivery ?? {})[id]?.review?.state === "approved";

/** The stored status, except a Done without evidence or without review is reported as such. */
export function effectiveActivity(m: ModelState, id: string): EffectiveActivity {
  const st = (m.activityStatus ?? {})[id] ?? "not_started";
  if (st !== "done") return st;
  if (!isDelivered(m, id)) return "done_unverified";
  return isAwaitingReview(m, id) ? "awaiting_review" : "done";
}

/** Output status as scored: an Approved output counts as a Draft until it has evidence and a reviewer's approval. */
export function effectiveArtefact(m: ModelState, id: string): ArtefactStatus {
  const st = (m.artefacts ?? {})[id] ?? "Missing";
  if (st !== "Approved") return st;
  return isDelivered(m, id) && !isAwaitingReview(m, id) ? "Approved" : "Draft";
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

// ---- review

export const REVIEW_NOTE_MIN = 5;
export const REVIEW_NOTE_MAX = 200;

/** Role that does the work on an item: the practice owner, else the guide's typical owner. */
export function itemOwnerRoleId(id: string): string | null {
  const act = PRACTICE_ACTIVITIES.find((a) => a.id === id);
  if (act) return act.ownerRoleId;
  const g = guideShape(id);
  return g ? OWNER_ROLES[g.owner].roleId : null;
}

/** Roles that may review an item: a named person, not the item's owner role or the same person. */
export function reviewerOptions(m: ModelState, id: string): Role[] {
  const ownerId = itemOwnerRoleId(id);
  const owner = (m.roles ?? []).find((r) => r.id === ownerId);
  const ownerPerson = owner?.holder?.trim().toLowerCase() || null;
  return (m.roles ?? []).filter((r) => {
    const person = r.holder?.trim().toLowerCase();
    return Boolean(person) && r.id !== ownerId && person !== ownerPerson;
  });
}

export function reviewProblem(m: ModelState, id: string, reviewerRoleId: string | null | undefined): string | null {
  if (!reviewerRoleId) return "Choose who reviews it.";
  if (!reviewerOptions(m, id).some((r) => r.id === reviewerRoleId)) return "The reviewer must be a named person other than the item's owner.";
  return null;
}

export interface ReviewItem { id: string; name: string; type: "practice" | "output"; areaId: string }

/** Every item marked Done/Approved with full evidence that still waits for a reviewer. */
export function reviewQueue(m: ModelState): ReviewItem[] {
  const out: ReviewItem[] = [];
  for (const a of PRACTICE_ACTIVITIES) if (isAwaitingReview(m, a.id)) out.push({ id: a.id, name: a.name, type: "practice", areaId: a.areaId });
  for (const area of KNOWLEDGE_AREAS) for (const art of area.artefacts) if (isAwaitingReview(m, art.id)) out.push({ id: art.id, name: art.name, type: "output", areaId: area.id });
  return out;
}

/** Counts for "Needs attention": awaiting review, sent back, and marked done without evidence. */
export function reviewCounts(m: ModelState) {
  const actIds = PRACTICE_ACTIVITIES.map((a) => a.id);
  const artIds = KNOWLEDGE_AREAS.flatMap((a) => a.artefacts.map((x) => x.id));
  const missing = unverifiedCounts(m, actIds, artIds);
  const sentBack = Object.values(m.delivery ?? {}).filter((d) => d?.review?.state === "sent_back").length;
  return { awaiting: reviewQueue(m).length, sentBack, evidenceMissing: missing.activities + missing.artefacts };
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
  const d = (m.delivery ?? {})[id];
  if (d?.review && d.review.state !== "sent_back") delete d.review;
}

/** Done/Approved with full evidence goes into the review queue (an earlier approval stands). */
function submitForReview(m: ModelState, id: string) {
  const d = ensure(m, id);
  if (d.review?.state !== "approved") d.review = { state: "awaiting", at: isoDay() };
}

/** Leaving Done/Approved withdraws the item from review; a send-back note stays until it is resubmitted. */
function withdrawReview(m: ModelState, id: string) {
  const d = (m.delivery ?? {})[id];
  if (d?.review && d.review.state !== "sent_back") delete d.review;
}

export function approveItem(m: ModelState, id: string, reviewerRoleId: string, note?: string): StatusResult {
  if (!isAwaitingReview(m, id)) return { ok: false, reason: "Only items marked done with full evidence can be approved." };
  const problem = reviewProblem(m, id, reviewerRoleId);
  if (problem) return { ok: false, reason: problem };
  const text = (note ?? "").trim().slice(0, REVIEW_NOTE_MAX);
  ensure(m, id).review = { state: "approved", reviewerRoleId, at: isoDay(), ...(text ? { note: text } : {}) };
  return { ok: true };
}

export function sendBackItem(m: ModelState, id: string, reviewerRoleId: string, note: string): StatusResult {
  if (!isAwaitingReview(m, id)) return { ok: false, reason: "Only items waiting for review can be sent back." };
  const problem = reviewProblem(m, id, reviewerRoleId);
  if (problem) return { ok: false, reason: problem };
  const text = note.trim();
  if (text.length < REVIEW_NOTE_MIN) return { ok: false, reason: `Say in a few words what is missing (at least ${REVIEW_NOTE_MIN} characters).` };
  if (text.length > REVIEW_NOTE_MAX) return { ok: false, reason: `Keep the note under ${REVIEW_NOTE_MAX} characters.` };
  if ((m.activityStatus ?? {})[id] === "done") m.activityStatus[id] = "in_progress";
  if ((m.artefacts ?? {})[id] === "Approved") m.artefacts[id] = "Draft";
  ensure(m, id).review = { state: "sent_back", reviewerRoleId, note: text, at: isoDay() };
  return { ok: true };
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
  const before = JSON.stringify(d.evidence[String(slot)] ?? null);
  if (link) d.evidence[String(slot)] = { kind: link.kind, ref: link.ref.trim() };
  else delete d.evidence[String(slot)];
  // Evidence changed after approval: it goes back to the reviewer.
  if (d.review?.state === "approved" && before !== JSON.stringify(d.evidence[String(slot)] ?? null)) d.review = { state: "awaiting", at: isoDay() };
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

/** Sets a checklist status. Done is refused (and the item set to In progress) until it is delivered; a delivered Done waits for review. */
export function requestActivityStatus(m: ModelState, id: string, status: ActivityStatus): StatusResult {
  if (!m.activityStatus) m.activityStatus = {};
  if (status === "done" && !isDelivered(m, id)) {
    if ((m.activityStatus[id] ?? "not_started") === "not_started") m.activityStatus[id] = "in_progress";
    return { ok: false, reason: blockedReason(m, id) };
  }
  m.activityStatus[id] = status;
  if (status === "done") submitForReview(m, id); else withdrawReview(m, id);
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
  if (status === "Approved") submitForReview(m, id); else withdrawReview(m, id);
  return { ok: true };
}

/** Test and demo helper: tick every point and link a note to every deliverable of an item. */
export function deliverFully(m: ModelState, id: string, note = "Evidence recorded in the programme folder for this item.") {
  const g = guideShape(id);
  if (!g) return;
  for (let i = 0; i < g.done; i++) setCriterion(m, id, i, true);
  for (let i = 0; i < g.deliverables; i++) setEvidence(m, id, i, { kind: "note", ref: note });
}

/** Test and demo helper: approve an item that is awaiting review with the first valid reviewer. */
export function approveWithFirstReviewer(m: ModelState, id: string): StatusResult {
  const reviewer = reviewerOptions(m, id)[0];
  return reviewer ? approveItem(m, id, reviewer.id) : { ok: false, reason: "No reviewer available." };
}
