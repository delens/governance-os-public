import type { AuditEntry, DocumentRecord, ModelState, Weakness } from "../types";
import { dayPassed } from "./day";
import { getRole, isVacant } from "./helpers";
import { newId } from "./ids";

export const documents = (m: ModelState): DocumentRecord[] => m.documents ?? [];

export const documentReviewOverdue = (d: DocumentRecord, now = Date.now()) =>
  d.status === "approved" && dayPassed(d.reviewDue, now);

const BINDING: DocumentRecord["kind"][] = ["policy", "standard"];

/** Checks on the documents and records register. */
export function documentWeaknesses(m: ModelState, now = Date.now()): Omit<Weakness, "id">[] {
  const out: Omit<Weakness, "id">[] = [];
  const link = { to: "/registers" as const, tab: "documents" };
  for (const d of documents(m)) {
    if (d.status === "retired") continue;
    const owner = d.ownerRoleId ? getRole(m, d.ownerRoleId) : undefined;
    if (!owner || isVacant(owner))
      out.push({ category: "Documents", severity: BINDING.includes(d.kind) ? "high" : "medium", title: `${cap(d.kind)} "${d.title}" has no named owner`, evidence: owner ? `${owner.name} is vacant.` : "No owner role is set.", impact: "Nobody keeps the document current or answers questions about it.", fix: "Name an owner role with a person in it.", link });
    if (documentReviewOverdue(d, now))
      out.push({ category: "Documents", severity: BINDING.includes(d.kind) ? "high" : "medium", title: `${cap(d.kind)} "${d.title}" is past its review date`, evidence: `Review was due ${d.reviewDue.slice(0, 10)} (version ${d.version}).`, impact: "People follow a version nobody has confirmed is still right.", fix: "Review it with the owner, re-approve and set the next review date.", link });
    if (d.ownerRoleId && d.approverRoleId && d.ownerRoleId === d.approverRoleId)
      out.push({ category: "Documents", severity: "medium", title: `${cap(d.kind)} "${d.title}" is approved by its own owner`, evidence: "Owner and approver are the same role.", impact: "No second pair of eyes before the document applies.", fix: "Set a different approver, e.g. the governance council.", link });
    if (BINDING.includes(d.kind) && d.status !== "approved")
      out.push({ category: "Documents", severity: "medium", title: `${cap(d.kind)} "${d.title}" is not approved yet`, evidence: `Status: ${d.status}.`, impact: "It cannot be enforced or audited against while it is a draft.", fix: "Take it to the approver and record the approval date.", link });
    if (d.status === "approved" && !d.reviewDue)
      out.push({ category: "Documents", severity: "low", title: `${cap(d.kind)} "${d.title}" has no next review date`, evidence: "Approved, but no review date is set.", impact: "It will quietly go out of date.", fix: "Set a review date, usually within 12 months.", link });
  }
  return out;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function newDocument(): DocumentRecord {
  return { id: newId("doc"), title: "New document", kind: "procedure", version: "0.1", ownerRoleId: null, approverRoleId: null, status: "draft", approvedOn: "", reviewDue: "", location: "", summary: "" };
}

/** A document's history from the change log, newest first. Follows renames ("title: A → B"). */
export function documentHistory(m: ModelState, d: DocumentRecord): AuditEntry[] {
  const names = new Set([d.title]);
  const out: AuditEntry[] = [];
  for (const e of [...(m.auditLog ?? [])].reverse()) {
    if (e.area !== "Documents" || !names.has(e.label)) continue;
    out.push(e);
    const rename = /^title: (.+) → (.+)$/.exec(e.detail ?? "");
    if (rename && names.has(rename[2]!)) names.add(rename[1]!);
  }
  return out;
}
