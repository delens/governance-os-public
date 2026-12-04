import type { ModelState, Severity } from "../types";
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

const SEV_ORDER: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3 };

/** Everything that sits with one owner, or with nobody: cost, open issues, critical data, findings, reviews. */
export function ownerFocus(m: ModelState, ownerRoleId: string | null, now = Date.now()): OwnerFocus {
  const role = ownerRoleId ? m.roles.find((r) => r.id === ownerRoleId) : undefined;
  const owner = ownerRoleId ? role?.name ?? ownerRoleId : "No owner";
  const costItems = dqExposure(m).items.filter((it) => exposureOwnerOf(m, it) === ownerRoleId).sort((a, b) => b.cost - a.cost);
  const cdeOwner = (id: string | undefined) => (id ? m.cdes.find((c) => c.id === id)?.ownerRoleId ?? null : null);
  const issues = m.dqIssues
    .filter((i) => i.stage !== "Closed" && (i.ownerRoleId ?? cdeOwner(i.cdeId)) === ownerRoleId)
    .map((i) => ({ id: i.id, title: i.title, stage: i.stage }));
  const cdes = m.cdes.filter((c) => (c.ownerRoleId ?? null) === ownerRoleId).map((c) => ({ id: c.id, name: c.name }));
  // A finding is this owner's when it names the role, one of their critical data elements, or one of their open issues.
  const marks = role ? [role.name, ...cdes.map((c) => `"${c.name}"`), ...issues.map((i) => i.id)] : [];
  const mine = (text: string) => marks.some((k) => text.includes(k));
  const findings = findWeaknesses(m, now)
    .filter((w) => (role ? mine(w.title) || w.evidence.includes(role.name) : NO_OWNER.test(w.title)))
    .sort((a, b) => SEV_ORDER[a.severity] - SEV_ORDER[b.severity])
    .map((w) => ({ title: w.title, severity: w.severity }));
  const reviews = ownerRoleId ? reviewQueue(m).filter((q) => itemOwnerRoleId(q.id) === ownerRoleId) : [];
  return { ownerRoleId, owner, holder: role?.holder ?? null, cost: costItems.reduce((a, x) => a + x.cost, 0), costItems, issues, cdes, findings, reviews };
}
