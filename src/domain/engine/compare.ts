import type { ModelState } from "../types";
import { overallMaturity } from "./maturity";
import { findWeaknesses, healthScore } from "./validation";
import { healthReadiness } from "./health-readiness";

/** One thing that exists in both models but differs. */
export interface Change { name: string; what: string[] }
export interface GroupDiff { label: string; added: string[]; removed: string[]; changed: Change[] }
export interface ModelDiff {
  /** Headline numbers for each side. Health is null while a model is too empty to score. */
  before: Side; now: Side;
  groups: GroupDiff[];
  /** Total number of differences. */
  total: number;
}
interface Side { version: number; maturity: number; health: number | null; findings: number; label: string }

type Rec = { id: string };
interface Spec {
  label: string;
  rows: (m: ModelState) => readonly Rec[];
  name: (x: never) => string;
  /** Fields worth reporting when they change. `show` turns the stored value into words. */
  fields: { key: string; label: string; show?: (v: unknown, m: ModelState) => string }[];
}

const roleName = (v: unknown, m: ModelState) => (v ? (m.roles.find((r) => r.id === v)?.name ?? "unknown role") : "no one");
const plain = (v: unknown) => (v === null || v === undefined || v === "" ? "empty" : typeof v === "boolean" ? (v ? "yes" : "no") : String(v));
const owner = { key: "ownerRoleId", label: "owner", show: roleName };
const steward = { key: "stewardRoleId", label: "steward", show: roleName };

const SPECS: Spec[] = [
  { label: "Glossary terms", rows: (m) => m.terms, name: (x: { name: string }) => x.name, fields: [{ key: "status", label: "status" }, { key: "definition", label: "definition", show: () => "reworded" }, owner, steward] },
  { label: "Critical data elements", rows: (m) => m.cdes, name: (x: { name: string }) => x.name, fields: [owner, steward, { key: "certified", label: "certified" }] },
  { label: "Roles and people", rows: (m) => m.roles, name: (x: { name: string }) => x.name, fields: [{ key: "holder", label: "person" }] },
  { label: "Governance processes", rows: (m) => m.processes, name: (x: { name: string }) => x.name, fields: [] },
  { label: "Systems", rows: (m) => m.systems, name: (x: { name: string }) => x.name, fields: [{ key: "custodianRoleId", label: "custodian", show: roleName }] },
  { label: "Data quality issues", rows: (m) => m.dqIssues, name: (x: { title: string }) => x.title, fields: [{ key: "stage", label: "stage" }, { key: "severity", label: "severity" }, owner] },
  { label: "Data quality rules", rows: (m) => m.dqRules, name: (x: { name: string }) => x.name, fields: [{ key: "target", label: "target %" }, { key: "threshold", label: "minimum %" }, owner] },
  { label: "AI data rules", rows: (m) => m.aiRules ?? [], name: (x: { source: string }) => x.source, fields: [{ key: "permission", label: "decision" }, owner] },
  { label: "Master data", rows: (m) => m.masterEntities ?? [], name: (x: { name: string }) => x.name, fields: [owner, steward] },
  { label: "Certified reports", rows: (m) => m.reports ?? [], name: (x: { name: string }) => x.name, fields: [{ key: "status", label: "status" }, owner] },
  { label: "Documents", rows: (m) => m.documents ?? [], name: (x: { title: string }) => x.title, fields: [{ key: "status", label: "status" }, { key: "version", label: "version" }, owner] },
];

function side(m: ModelState): Side {
  const ws = findWeaknesses(m);
  return { version: m.version, maturity: overallMaturity(m), health: healthReadiness(m).scored ? healthScore(ws) : null, findings: ws.length, label: m.orgName ?? "" };
}

/**
 * Read-only comparison of a saved model (`before`) with the model in use (`now`).
 * Records are matched by id, so a rename shows as one change and not as a removal plus an addition.
 */
export function compareModels(before: ModelState, now: ModelState): ModelDiff {
  const groups: GroupDiff[] = [];
  for (const spec of SPECS) {
    const was = new Map(spec.rows(before).map((r) => [r.id, r]));
    const is = new Map(spec.rows(now).map((r) => [r.id, r]));
    const nm = (r: Rec) => spec.name(r as never) || "(unnamed)";
    const added = [...is.values()].filter((r) => !was.has(r.id)).map(nm);
    const removed = [...was.values()].filter((r) => !is.has(r.id)).map(nm);
    const changed: Change[] = [];
    for (const r of is.values()) {
      const old = was.get(r.id);
      if (!old) continue;
      const what: string[] = [];
      if (nm(old) !== nm(r)) what.push(`renamed from “${nm(old)}”`);
      for (const f of spec.fields) {
        const a = (old as unknown as Record<string, unknown>)[f.key], b = (r as unknown as Record<string, unknown>)[f.key];
        if (JSON.stringify(a ?? null) === JSON.stringify(b ?? null)) continue;
        what.push(f.show && f.key === "definition" ? `${f.label} ${f.show(b, now)}` : `${f.label}: ${f.show ? f.show(a, before) : plain(a)} → ${f.show ? f.show(b, now) : plain(b)}`);
      }
      if (what.length) changed.push({ name: nm(r), what });
    }
    if (added.length || removed.length || changed.length) groups.push({ label: spec.label, added, removed, changed });
  }
  const total = groups.reduce((n, g) => n + g.added.length + g.removed.length + g.changed.length, 0);
  return { before: side(before), now: side(now), groups, total };
}

const csvCell = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
/** The differences as rows: area, kind of change, item, detail. */
export function diffCsv(d: ModelDiff): string {
  const rows: string[][] = [["Area", "Change", "Item", "Detail"]];
  for (const g of d.groups) {
    for (const n of g.added) rows.push([g.label, "Added", n, ""]);
    for (const n of g.removed) rows.push([g.label, "Removed", n, ""]);
    for (const c of g.changed) rows.push([g.label, "Changed", c.name, c.what.join("; ")]);
  }
  return rows.map((r) => r.map(csvCell).join(",")).join("\n") + "\n";
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * A short plain-text summary of the differences for a committee note or an email: the headline,
 * the three numbers, then one line per area that changed with up to three examples.
 */
export function diffDigest(d: ModelDiff, fileName = "the saved file"): string {
  const h = (v: number | null) => (v === null ? "not scored" : String(v));
  const lines = [
    d.total === 0
      ? `Since ${fileName} (version ${d.before.version}) nothing has changed in the records compared (now version ${d.now.version}).`
      : `Since ${fileName} (version ${d.before.version}) there ${d.total === 1 ? "is" : "are"} ${plural(d.total, "difference")} (now version ${d.now.version}).`,
    `Model health ${h(d.before.health)} to ${h(d.now.health)}, maturity ${d.before.maturity} to ${d.now.maturity}, open findings ${d.before.findings} to ${d.now.findings}.`,
  ];
  for (const g of d.groups) {
    const n = g.added.length + g.removed.length + g.changed.length;
    if (!n) continue;
    const parts = [g.added.length && `${g.added.length} added`, g.removed.length && `${g.removed.length} removed`, g.changed.length && `${g.changed.length} changed`].filter(Boolean).join(", ");
    const examples = [...g.added.map((x) => `+ ${x}`), ...g.removed.map((x) => `- ${x}`), ...g.changed.map((c) => `${c.name}: ${c.what.join("; ")}`)].slice(0, 3);
    lines.push(`${g.label}: ${parts}. ${examples.join(" | ")}${n > 3 ? ` | and ${n - 3} more` : ""}`);
  }
  return lines.join("\n");
}
