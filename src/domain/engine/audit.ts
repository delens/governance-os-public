import type { AuditEntry, ModelState } from "../types";
import { newId } from "./ids";

/** Newest entries kept in the model. Older ones drop off; a period close keeps its own snapshot. */
export const AUDIT_CAP = 400;

type Item = { id: string } & Record<string, unknown>;
const AREAS: [keyof ModelState, string][] = [
  ["bodies", "Governance bodies"], ["roles", "Roles"], ["processes", "Processes"], ["decisionRights", "Decision rights"],
  ["workflows", "Workflows"], ["controls", "Controls"], ["kpis", "KPIs"], ["cdes", "Critical data"], ["terms", "Glossary"],
  ["dqRules", "Business rules"], ["dqIssues", "Data quality issues"], ["aiRules", "AI data rules"], ["aiTools", "AI tools"],
  ["systems", "Systems"], ["flows", "Data flows"], ["masterEntities", "Master data"], ["codeLists", "Code lists"],
  ["processingActivities", "Processing records"], ["retentionRules", "Retention schedule"], ["reports", "Certified reports"],
  ["documents", "Documents"], ["ethicsReviews", "Ethics reviews"],
];
const SKIP_FIELDS = new Set(["history", "lineageCoverage", "lineageSource"]);

function labelOf(m: ModelState, area: keyof ModelState, x: Item): string {
  if (area === "flows") {
    const sys = (id: unknown) => m.systems.find((s) => s.id === id)?.name ?? String(id);
    return `${sys(x["from"])} → ${sys(x["to"])}`;
  }
  for (const k of ["name", "title", "source", "recordClass", "decision"]) if (typeof x[k] === "string" && x[k]) return x[k] as string;
  return x.id;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const short = (v: unknown) => { const s = v === undefined || v === null || v === "" ? "—" : typeof v === "string" ? v : JSON.stringify(v); return s.length > 40 ? `${s.slice(0, 37)}…` : s; };

/** What changed between two versions of the model, as change-log lines. Pure; never looks at the log itself. */
export function diffModels(before: ModelState, after: ModelState, at = new Date().toISOString()): AuditEntry[] {
  const out: AuditEntry[] = [];
  const push = (e: Omit<AuditEntry, "id" | "at" | "version">) => out.push({ id: newId("au"), at, version: after.version, ...e });
  for (const [key, area] of AREAS) {
    const a = (before[key] ?? []) as unknown as Item[];
    const b = (after[key] ?? []) as unknown as Item[];
    if (a === b || !Array.isArray(a) || !Array.isArray(b)) continue;
    const old = new Map(a.map((x) => [x.id, x]));
    const now = new Map(b.map((x) => [x.id, x]));
    for (const x of b) {
      const o = old.get(x.id);
      if (!o) { push({ kind: "change", area, action: "added", label: labelOf(after, key, x) }); continue; }
      if (same(o, x)) continue;
      const fields = Object.keys({ ...o, ...x }).filter((k) => !SKIP_FIELDS.has(k) && !same(o[k], x[k]));
      if (!fields.length) continue;
      if (key === "documents" && o["status"] !== "approved" && x["status"] === "approved") {
        push({ kind: "approval", area, action: "approved", label: labelOf(after, key, x), detail: `version ${String(x["version"])}` });
        continue;
      }
      const detail = fields.includes("stage") ? `stage: ${short(o["stage"])} → ${short(x["stage"])}`
        : fields.includes("status") ? `status: ${short(o["status"])} → ${short(x["status"])}`
        : fields.length === 1 && typeof x[fields[0]!] !== "object" ? `${fields[0]}: ${short(o[fields[0]!])} → ${short(x[fields[0]!])}`
        : fields.slice(0, 3).join(", ") + (fields.length > 3 ? ` +${fields.length - 3}` : "");
      push({ kind: "change", area, action: "changed", label: labelOf(after, key, x), detail });
    }
    for (const x of a) if (!now.has(x.id)) push({ kind: "change", area, action: "removed", label: labelOf(before, key, x) });
  }
  // Artefacts and delivery reviews are the model's approvals.
  for (const [id, st] of Object.entries(after.artefacts ?? {})) {
    const was = before.artefacts?.[id];
    if (was !== st) push({ kind: st === "Approved" ? "approval" : "change", area: "Artefacts", action: st === "Approved" ? "approved" : "changed", label: id, detail: `${was ?? "Missing"} → ${st}` });
  }
  for (const [id, d] of Object.entries(after.delivery ?? {})) {
    const was = before.delivery?.[id]?.review?.state;
    const st = d.review?.state;
    if (st && st !== was && st !== "awaiting") push({ kind: "approval", area: "Reviews", action: st === "approved" ? "approved" : "sent back", label: id, ...(d.review?.note ? { detail: d.review.note } : {}) });
  }
  if (!same(before.raci, after.raci)) {
    const changed = Object.keys({ ...before.raci, ...after.raci }).filter((p) => !same(before.raci[p], after.raci[p]));
    for (const p of changed) push({ kind: "change", area: "RACI", action: "changed", label: after.processes.find((x) => x.id === p)?.name ?? p });
  }
  const answered = Object.keys({ ...before.answers, ...after.answers }).filter((q) => before.answers[q] !== after.answers[q]).length;
  if (answered) push({ kind: "change", area: "Diagnostic", action: "changed", label: `${answered} answer${answered === 1 ? "" : "s"}` });
  if (before.orgName !== after.orgName) push({ kind: "change", area: "Company", action: "changed", label: "Company name", detail: `${short(before.orgName ?? "")} → ${short(after.orgName ?? "")}` });
  return out;
}

/** Appends entries in place (for the store's mutable edit), keeping the newest AUDIT_CAP. */
export function appendAudit(m: ModelState, entries: AuditEntry[]): void {
  if (!entries.length) return;
  const log = [...(m.auditLog ?? []), ...entries];
  m.auditLog = log.length > AUDIT_CAP ? log.slice(log.length - AUDIT_CAP) : log;
}

/** Entries at or after an ISO date (yyyy-mm-dd or full timestamp), newest first. */
export function changesSince(m: ModelState, since: string): AuditEntry[] {
  return (m.auditLog ?? []).filter((e) => e.at >= since).slice().reverse();
}

export function summarizeChanges(entries: AuditEntry[]) {
  const by = (k: AuditEntry["action"]) => entries.filter((e) => e.action === k).length;
  const areas = new Map<string, number>();
  for (const e of entries) areas.set(e.area, (areas.get(e.area) ?? 0) + 1);
  return {
    total: entries.length, added: by("added"), changed: by("changed"), removed: by("removed"),
    approvals: entries.filter((e) => e.kind === "approval").length,
    areas: [...areas.entries()].sort((a, b) => b[1] - a[1]),
  };
}
