import { csvCell } from "./audit";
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
  for (const k of m.kpis) if (k.ownerRoleId === id) out.push({ kind: "Measure", label: k.name });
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
  // Everything else that names a role through a "...RoleId" field (measures, registers, rules, controls, exceptions): clear it.
  const sweep = (v: unknown): void => {
    if (Array.isArray(v)) { v.forEach(sweep); return; }
    if (!v || typeof v !== "object") return;
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
      if (k.endsWith("RoleId") && x === id) (v as Record<string, unknown>)[k] = null;
      else if (x && typeof x === "object") sweep(x);
    }
  };
  // Decision rights, controls, AI datasets and reviews require a role, so they keep pointing at it and their checks flag the gap.
  const SKIP = new Set(["roles", "auditLog", "periods", "decisionRights", "controls", "aiDatasets", "delivery", "raci", "workflows"]);
  for (const [k, v] of Object.entries(m)) if (!SKIP.has(k)) sweep(v);
}

/** One thing a role answers for, with where to open it. */
export interface RoleItem { kind: string; label: string; to?: string; search?: Record<string, string> }

const NAME_LINKS: Record<string, { to: string; tab?: string }> = {
  "Control": { to: "/configure", tab: "controls" },
  "Critical data element": { to: "/design", tab: "model" },
  "Glossary term": { to: "/catalog", tab: "glossary" },
  "System": { to: "/catalog", tab: "systems" },
  "Master data entity": { to: "/registers", tab: "master" },
  "Code list": { to: "/registers", tab: "reference" },
  "Processing record": { to: "/registers", tab: "processing" },
  "Retention rule": { to: "/registers", tab: "retention" },
  "Report": { to: "/registers", tab: "reports" },
};
const PAGE_LINKS: Record<string, { to: string; tab?: string }> = {
  "Workflow step": { to: "/configure", tab: "workflows" },
  "Workflow escalation": { to: "/configure", tab: "workflows" },
  "Decision right": { to: "/design", tab: "rights" },
  "AI dataset": { to: "/ai-rules" },
  "AI data rule": { to: "/ai-rules" },
  "Ethics review": { to: "/protect" },
  "Quality issue": { to: "/dq-issues" },
  "Data contract": { to: "/registers", tab: "contracts" },
};

/** Add the link that opens one reference. */
export function withLink(r: RoleReference): RoleItem {
  const byName = NAME_LINKS[r.kind];
  if (byName) return { ...r, to: byName.to, search: { ...(byName.tab ? { tab: byName.tab } : {}), q: r.label.slice(0, 80) } };
  const page = PAGE_LINKS[r.kind];
  if (page) return { ...r, to: page.to, ...(page.tab ? { search: { tab: page.tab } } : {}) };
  return { ...r };
}

/** Everything a role is named on (as owner, steward, custodian or reviewer), each with a link to open it. "My items" for a role. */
export function roleItems(m: ModelState, id: string): RoleItem[] {
  return roleReferences(m, id).map(withLink);
}

/** The items as a spreadsheet: type, item. */
export function roleItemsCsv(items: RoleItem[]): string {
  return "\uFEFF" + [["Type", "Item"], ...items.map((i) => [i.kind, i.label])].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
