import { csvCell } from "./audit";
import { roleReferences, withLink, type RoleItem, type RoleReference } from "./roles";
import type { ModelState } from "../types";

export interface TeamRow { roleId: string; role: string; person: string; counts: Record<string, number>; total: number }
export interface TeamView { kinds: string[]; rows: TeamRow[]; unowned: RoleItem[]; totals: Record<string, number> }

/** Items that name one responsible role, with that role's id. Used to find what nobody answers for. */
function ownerSlots(m: ModelState): { ref: RoleReference; roleId: string | null | undefined }[] {
  const out: { ref: RoleReference; roleId: string | null | undefined }[] = [];
  for (const c of m.controls) out.push({ ref: { kind: "Control", label: c.name }, roleId: c.ownerRoleId });
  for (const c of m.cdes) out.push({ ref: { kind: "Critical data element", label: c.name }, roleId: c.ownerRoleId });
  for (const t of m.terms ?? []) out.push({ ref: { kind: "Glossary term", label: t.name }, roleId: t.ownerRoleId });
  for (const s of m.systems ?? []) out.push({ ref: { kind: "System", label: s.name }, roleId: s.custodianRoleId });
  for (const d of m.decisionRights) out.push({ ref: { kind: "Decision right", label: d.decision }, roleId: d.ownerRoleId });
  for (const a of m.aiDatasets) out.push({ ref: { kind: "AI dataset", label: a.name }, roleId: a.ownerRoleId });
  for (const a of m.aiRules ?? []) out.push({ ref: { kind: "AI data rule", label: a.source }, roleId: a.ownerRoleId });
  for (const e of m.ethicsReviews ?? []) out.push({ ref: { kind: "Ethics review", label: e.title }, roleId: e.ownerRoleId });
  for (const c of m.commsPlan ?? []) out.push({ ref: { kind: "Communication", label: `${c.audience}: ${c.message}` }, roleId: c.ownerRoleId });
  for (const i of m.dqIssues) if (i.stage !== "Closed") out.push({ ref: { kind: "Quality issue", label: i.title }, roleId: i.ownerRoleId });
  for (const e of m.masterEntities ?? []) out.push({ ref: { kind: "Master data entity", label: e.name }, roleId: e.ownerRoleId });
  for (const c of m.codeLists ?? []) out.push({ ref: { kind: "Code list", label: c.name }, roleId: c.ownerRoleId });
  for (const a of m.processingActivities ?? []) out.push({ ref: { kind: "Processing record", label: a.name }, roleId: a.ownerRoleId });
  for (const r of m.retentionRules ?? []) out.push({ ref: { kind: "Retention rule", label: r.recordClass }, roleId: r.ownerRoleId });
  for (const r of m.reports ?? []) out.push({ ref: { kind: "Report", label: r.name }, roleId: r.ownerRoleId });
  for (const f of m.flows ?? []) if (f.contract && f.contract.status !== "none") out.push({ ref: { kind: "Data contract", label: `${f.from} \u2192 ${f.to}` }, roleId: f.contract.producerRoleId });
  return out;
}

/** Who answers for what across the whole team: one row per role, one column per type, plus the items nobody owns. */
export function teamView(m: ModelState): TeamView {
  const known = new Set(m.roles.map((r) => r.id));
  const rows: TeamRow[] = m.roles.map((r) => {
    const counts: Record<string, number> = {};
    const refs = roleReferences(m, r.id);
    for (const x of refs) counts[x.kind] = (counts[x.kind] ?? 0) + 1;
    return { roleId: r.id, role: r.name, person: r.holder ?? "", counts, total: refs.length };
  });
  const unowned = ownerSlots(m).filter((s) => !s.roleId || !known.has(s.roleId)).map((s) => withLink(s.ref));
  const totals: Record<string, number> = {};
  for (const r of rows) for (const [k, n] of Object.entries(r.counts)) totals[k] = (totals[k] ?? 0) + n;
  for (const u of unowned) totals[u.kind] = totals[u.kind] ?? 0;
  const kinds = Object.keys(totals).sort((a, b) => (totals[b] ?? 0) - (totals[a] ?? 0) || a.localeCompare(b));
  return { kinds, rows: rows.filter((r) => r.total > 0).sort((a, b) => b.total - a.total || a.role.localeCompare(b.role)), unowned, totals };
}

/** The matrix as a spreadsheet: one line per role and type with the items, then the items with no owner. */
export function teamViewCsv(v: TeamView): string {
  const lines: (string | number)[][] = [["Role", "Person", ...v.kinds, "Total"]];
  for (const r of v.rows) lines.push([r.role, r.person, ...v.kinds.map((k) => r.counts[k] ?? 0), r.total]);
  lines.push(["No owner", "", ...v.kinds.map((k) => v.unowned.filter((u) => u.kind === k).length), v.unowned.length]);
  lines.push([]);
  lines.push(["Type", "Item with no owner"]);
  for (const u of v.unowned) lines.push([u.kind, u.label]);
  return "\uFEFF" + lines.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

const LIST_PAGES: Record<string, { to: string; tab: string }> = {
  "Critical data element": { to: "/design", tab: "model" },
  "Glossary term": { to: "/catalog", tab: "glossary" },
  "Master data entity": { to: "/registers", tab: "master" },
  "Code list": { to: "/registers", tab: "reference" },
  "Processing record": { to: "/registers", tab: "processing" },
  "Retention rule": { to: "/registers", tab: "retention" },
  "Report": { to: "/registers", tab: "reports" },
};

/**
 * The page that lists this type of thing, already filtered to one owner (`who` is a role id, or "none" for no owner).
 * Null for types whose page has no owner filter; their items still link one by one.
 */
export function ownerListLink(kind: string, who: string): { to: string; search: { tab: string; owner: string } } | null {
  const page = LIST_PAGES[kind];
  return page ? { to: page.to, search: { tab: page.tab, owner: who } } : null;
}
