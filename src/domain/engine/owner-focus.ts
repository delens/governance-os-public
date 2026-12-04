import type { DQIssue, ModelState, Severity, Weakness } from "../types";
import { dqExposure, exposureOwnerOf, type ExposureItem } from "./cost";
import { itemOwnerRoleId, reviewQueue, type ReviewItem } from "./delivery";
import { findWeaknesses } from "./validation";

/** Findings that name a missing owner, for the "No owner" view. */
const NO_OWNER = /no (accountable |named )?owner|without (an )?owner|owner vacant|has no owner/i;

export interface OwnerFocus {
  ownerRoleId: string | null;
  owner: string;
  holder: string | null;
  cost: number;
  costItems: ExposureItem[];
  /** Open DQ issues this owner answers for (the issue owner, else the CDE owner). */
  issues: { id: string; title: string; stage: string }[];
  /** Critical data elements this owner is accountable for; for "No owner", the ones nobody owns. */
  cdes: { id: string; name: string }[];
  /** Review findings that name this role, or for "No owner" the missing-owner findings. */
  findings: { title: string; severity: Severity }[];
  /** Delivered items of this role waiting for someone else to review them. */
  reviews: ReviewItem[];
}


/** Who answers for a DQ issue: its own owner, else the owner of its critical data element, else nobody (null). */
export function issueOwnerOf(m: ModelState, i: DQIssue): string | null {
  return i.ownerRoleId ?? (i.cdeId ? m.cdes.find((c) => c.id === i.cdeId)?.ownerRoleId ?? null : null);
}

/** DQ issues that sit with one owner (or with nobody), in log order; open ones only when asked. */
export function issuesForOwner(m: ModelState, ownerRoleId: string | null, openOnly = false): DQIssue[] {
  return m.dqIssues.filter((i) => (!openOnly || i.stage !== "Closed") && issueOwnerOf(m, i) === ownerRoleId);
}

/** Everything that sits with one owner, or with nobody: cost, open issues, critical data, findings, reviews. */
export function ownerFocus(m: ModelState, ownerRoleId: string | null, now = Date.now()): OwnerFocus {
  const role = ownerRoleId ? m.roles.find((r) => r.id === ownerRoleId) : undefined;
  const owner = ownerRoleId ? role?.name ?? ownerRoleId : "No owner";
  const costItems = dqExposure(m).items.filter((it) => exposureOwnerOf(m, it) === ownerRoleId).sort((a, b) => b.cost - a.cost);
  const issues = issuesForOwner(m, ownerRoleId, true).map((i) => ({ id: i.id, title: i.title, stage: i.stage }));
  const cdes = m.cdes.filter((c) => (c.ownerRoleId ?? null) === ownerRoleId).map((c) => ({ id: c.id, name: c.name }));
  const findings = findingsForOwner(m, ownerRoleId, findWeaknesses(m, now))
    .map((w) => ({ title: w.title, severity: w.severity }));
  const reviews = ownerRoleId ? reviewQueue(m).filter((q) => itemOwnerRoleId(q.id) === ownerRoleId) : [];
  return { ownerRoleId, owner, holder: role?.holder ?? null, cost: costItems.reduce((a, x) => a + x.cost, 0), costItems, issues, cdes, findings, reviews };
}

/** URL value for an owner: the role id, or "none" for findings and cost nobody owns. */
export const ownerParam = (ownerRoleId: string | null): string => ownerRoleId ?? "none";
export const ownerFromParam = (v: string): string | null => (v === "none" ? null : v);

/**
 * Who a finding belongs to: null when it is about a missing owner, otherwise the role it names, the owner of the
 * critical data element it quotes, or the owner of the DQ issue it cites. Undefined when it points at nobody in particular.
 */
export function ownerOfFinding(m: ModelState, w: Pick<Weakness, "title" | "evidence">): string | null | undefined {
  if (NO_OWNER.test(w.title)) return null;
  const role = [...m.roles].sort((a, b) => b.name.length - a.name.length).find((r) => w.title.includes(r.name));
  if (role) return role.id;
  const cde = m.cdes.find((c) => w.title.includes(`"${c.name}"`) || w.title.endsWith(` on ${c.name}`));
  if (cde) return cde.ownerRoleId ?? null;
  const issue = m.dqIssues.find((i) => new RegExp(`\\b${i.id}\\b`).test(w.title));
  if (issue) return issue.ownerRoleId ?? m.cdes.find((c) => c.id === issue.cdeId)?.ownerRoleId ?? null;
  const byEvidence = m.roles.find((r) => w.evidence.includes(r.name));
  return byEvidence ? byEvidence.id : undefined;
}

const SEV_RANK: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3 };

/** The findings that belong to one owner (or to nobody), worst first. */
export function findingsForOwner<W extends Weakness>(m: ModelState, ownerRoleId: string | null, ws: W[]): W[] {
  return ws.filter((w) => ownerOfFinding(m, w) === ownerRoleId).sort((a, b) => SEV_RANK[a.severity] - SEV_RANK[b.severity]);
}
