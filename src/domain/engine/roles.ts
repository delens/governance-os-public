import type { ModelState } from "../types";

export interface RoleReference {
  /** Page area where the reference lives, e.g. "Workflow step". */
  kind: string;
  /** Name of the item that points at the role. */
  label: string;
}

/**
 * Everything that names a role as responsible. A role with references cannot be deleted until
 * they point elsewhere. RACI cells and backup links are not listed: removing the role clears them.
 */
export function roleReferences(m: ModelState, id: string): RoleReference[] {
  const out: RoleReference[] = [];
  for (const w of m.workflows) for (const s of w.steps) {
    if (s.roleId === id) out.push({ kind: "Workflow step", label: `${w.name}: ${s.name}` });
    else if (s.escalationRoleId === id) out.push({ kind: "Workflow escalation", label: `${w.name}: ${s.name}` });
  }
  for (const d of m.decisionRights) if (d.ownerRoleId === id || d.escalationRoleId === id) out.push({ kind: "Decision right", label: d.decision });
  for (const c of m.controls) if (c.ownerRoleId === id) out.push({ kind: "Control", label: c.name });
  for (const c of m.cdes) if (c.ownerRoleId === id || c.stewardRoleId === id) out.push({ kind: "Critical data element", label: c.name });
  for (const t of m.terms ?? []) if (t.ownerRoleId === id || t.stewardRoleId === id) out.push({ kind: "Glossary term", label: t.name });
  for (const s of m.systems ?? []) if (s.custodianRoleId === id) out.push({ kind: "System", label: s.name });
  for (const a of m.aiDatasets) if (a.ownerRoleId === id) out.push({ kind: "AI dataset", label: a.name });
  for (const a of m.aiRules ?? []) if (a.ownerRoleId === id) out.push({ kind: "AI data rule", label: a.source });
  for (const e of m.ethicsReviews ?? []) if (e.ownerRoleId === id) out.push({ kind: "Ethics review", label: e.title });
  for (const c of m.commsPlan ?? []) if (c.ownerRoleId === id) out.push({ kind: "Communication", label: `${c.audience}: ${c.message}` });
  for (const i of m.dqIssues) if (i.ownerRoleId === id && i.stage !== "Closed") out.push({ kind: "Quality issue", label: i.title });
  for (const e of m.masterEntities ?? []) if (e.ownerRoleId === id || e.stewardRoleId === id) out.push({ kind: "Master data entity", label: e.name });
  for (const c of m.codeLists ?? []) if (c.ownerRoleId === id) out.push({ kind: "Code list", label: c.name });
  for (const a of m.processingActivities ?? []) if (a.ownerRoleId === id) out.push({ kind: "Processing record", label: a.name });
  for (const r of m.retentionRules ?? []) if (r.ownerRoleId === id) out.push({ kind: "Retention rule", label: r.recordClass });
  for (const r of m.reports ?? []) if (r.ownerRoleId === id) out.push({ kind: "Report", label: r.name });
  for (const f of m.flows ?? []) if (f.contract && (f.contract.producerRoleId === id || f.contract.consumerRoleId === id)) out.push({ kind: "Data contract", label: `${f.from} → ${f.to}` });
  return out;
}

/** Remove a role and every optional pointer to it. Call only when roleReferences is empty. */
export function removeRoleFrom(m: ModelState, id: string): void {
  m.roles = m.roles.filter((r) => r.id !== id);
  m.roles.forEach((r) => { if (r.backupRoleId === id) delete r.backupRoleId; });
  Object.values(m.raci).forEach((row) => { delete row[id]; });
  m.cdes.forEach((c) => { if (c.ownerRoleId === id) c.ownerRoleId = null; if (c.stewardRoleId === id) c.stewardRoleId = null; });
  (m.terms ?? []).forEach((t) => { if (t.ownerRoleId === id) t.ownerRoleId = null; if (t.stewardRoleId === id) t.stewardRoleId = null; });
  (m.systems ?? []).forEach((s) => { if (s.custodianRoleId === id) s.custodianRoleId = null; });
  (m.aiRules ?? []).forEach((a) => { if (a.ownerRoleId === id) a.ownerRoleId = null; });
  m.dqIssues.forEach((i) => { if (i.ownerRoleId === id) i.ownerRoleId = null; });
  m.workflows.forEach((w) => w.steps.forEach((s) => { if (s.escalationRoleId === id) { delete s.escalationRoleId; delete s.escalateAfterHours; } }));
}
