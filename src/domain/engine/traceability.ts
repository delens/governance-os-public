import type { AuditEntry, DataFlow, DataSystem, ModelState, Weakness } from "../types";
import { newId } from "./ids";

/** CDEs a recall depends on: batch or lot numbers, serial numbers, material or SKU numbers. */
export const TRACE_PATTERN = /\b(batch|lot|serial|material|sku)\b/i;
export const traceCdes = (m: ModelState) => m.cdes.filter((c) => TRACE_PATTERN.test(c.name));

export interface TraceHop { flow: DataFlow; from: DataSystem | undefined; to: DataSystem | undefined; manualUncontrolled: boolean }
export interface TraceBreak { kind: "start" | "end"; systemId: string; systemName: string }
export interface TraceChain {
  cdeId: string;
  cdeName: string;
  /** Every path from where the CDE first appears to where it is last used, in order. */
  paths: TraceHop[][];
  hops: TraceHop[];
  breaks: TraceBreak[];
  manualHops: TraceHop[];
  status: "ready" | "at-risk" | "not-documented";
}

const MAX_PATHS = 12;

/** The chain of documented flows carrying one CDE, with where it breaks and which hops are manual and unchecked. */
export function traceChain(m: ModelState, cdeId: string): TraceChain {
  const cde = m.cdes.find((c) => c.id === cdeId);
  const sys = (id: string) => (m.systems ?? []).find((s) => s.id === id);
  const flows = (m.flows ?? []).filter((f) => f.cdeIds.includes(cdeId));
  const hop = (f: DataFlow): TraceHop => ({ flow: f, from: sys(f.from), to: sys(f.to), manualUncontrolled: f.mode === "Manual" && !f.controlled });
  const hops = flows.map(hop);
  const base = { cdeId, cdeName: cde?.name ?? cdeId, hops };
  if (!flows.length) return { ...base, paths: [], breaks: [], manualHops: [], status: "not-documented" };
  const incoming = new Set(flows.map((f) => f.to));
  const outgoing = new Set(flows.map((f) => f.from));
  const starts = [...new Set(flows.map((f) => f.from))].filter((id) => !incoming.has(id));
  const ends = [...new Set(flows.map((f) => f.to))].filter((id) => !outgoing.has(id));
  // A loop with no clear start: begin anywhere so the chain is still shown.
  const roots = starts.length ? starts : [flows[0]!.from];
  const paths: TraceHop[][] = [];
  const walk = (at: string, path: TraceHop[], seen: Set<string>) => {
    if (paths.length >= MAX_PATHS) return;
    const next = hops.filter((h) => h.flow.from === at && !seen.has(h.flow.to));
    if (!next.length) { if (path.length) paths.push(path); return; }
    for (const h of next) walk(h.flow.to, [...path, h], new Set([...seen, h.flow.to]));
  };
  for (const r of roots) walk(r, [], new Set([r]));
  const name = (id: string) => sys(id)?.name ?? id;
  const breaks: TraceBreak[] = [
    ...starts.filter((id) => sys(id)?.layer !== "Source").map((id) => ({ kind: "start" as const, systemId: id, systemName: name(id) })),
    ...ends.filter((id) => sys(id)?.layer !== "Consumption").map((id) => ({ kind: "end" as const, systemId: id, systemName: name(id) })),
  ];
  const manualHops = hops.filter((h) => h.manualUncontrolled);
  return { ...base, paths, breaks, manualHops, status: breaks.length || manualHops.length ? "at-risk" : "ready" };
}

export const traceChains = (m: ModelState): TraceChain[] => traceCdes(m).map((c) => traceChain(m, c.id));

/** Recall readiness: a recall needs the batch, lot or material number to travel from creation to shipment without a gap or an unchecked manual step. */
export function traceabilityWeaknesses(m: ModelState): Omit<Weakness, "id">[] {
  const out: Omit<Weakness, "id">[] = [];
  const link = { to: "/registers" as const, tab: "traceability" };
  for (const t of traceChains(m)) {
    if (t.status === "not-documented") {
      out.push({ category: "Traceability", severity: "medium", title: `No traceability chain documented for "${t.cdeName}"`, evidence: "No data flow carries this element.", impact: "In a recall nobody can show where affected batches or materials went.", fix: "Document the flows that carry it, from where it is created to shipment, in the catalogue.", link });
      continue;
    }
    if (t.status !== "at-risk") continue;
    const where = (h: TraceHop) => `${h.from?.name ?? h.flow.from} → ${h.to?.name ?? h.flow.to}`;
    const problems = [
      ...t.breaks.map((b) => (b.kind === "end" ? `the chain stops at "${b.systemName}", before shipment or use` : `the chain starts at "${b.systemName}", not where the data is created`)),
      ...t.manualHops.map((h) => `${where(h)} is keyed by hand with no reconciliation`),
    ];
    out.push({
      category: "Traceability", severity: "high",
      title: `"${t.cdeName}" is not recall-ready`,
      evidence: `${problems.join("; ")}.`.replace(/^./, (c) => c.toUpperCase()),
      impact: "A recall cannot follow affected lots end to end, or a mistyped number breaks the chain without anyone noticing.",
      fix: [t.breaks.length && "Document the flow that carries it on (or mark the start or end system's layer correctly)", t.manualHops.length && "automate the manual hop (scan or interface) or add a reconciliation control"].filter(Boolean).join("; ") + ".",
      link,
    });
  }
  return out;
}

export interface RecallCall {
  step: number;
  systemId: string;
  system: string;
  layer: string;
  /** Who runs the system (custodian role and person). */
  custodian: string;
  /** Who answers for the data (the element's owner). */
  owner: string;
  question: string;
  /** Why this call is harder than it should be, if it is. */
  risk: string;
}

const who = (m: ModelState, roleId: string | null | undefined): string => {
  if (!roleId) return "Nobody named";
  const r = m.roles.find((x) => x.id === roleId);
  if (!r) return roleId;
  return r.holder ? `${r.name} (${r.holder})` : `${r.name} (vacant)`;
};

/**
 * A recall drill: for one lot and a date, the systems to query in chain order, who to call for each and what to
 * ask. Manual, unchecked hops and the point where the chain stops are flagged, because that is where a real recall
 * loses lots.
 */
export function recallCallList(m: ModelState, cdeId: string, lot: string, since: string): RecallCall[] {
  const chain = traceChain(m, cdeId);
  const cde = m.cdes.find((c) => c.id === cdeId);
  const order: string[] = [];
  for (const p of chain.paths) for (const id of [p[0]!.flow.from, ...p.map((h) => h.flow.to)]) if (!order.includes(id)) order.push(id);
  const lotText = lot.trim() || "the affected lot";
  const sinceText = since ? ` since ${since}` : "";
  const brokenAt = new Set(chain.breaks.map((b) => b.systemId));
  return order.map((id, i) => {
    const s = (m.systems ?? []).find((x) => x.id === id);
    const into = chain.manualHops.filter((h) => h.flow.to === id);
    const risks = [
      ...into.map((h) => `arrives by hand from ${h.from?.name ?? h.flow.from} and nobody reconciles it: check the paper or spreadsheet trail`),
      ...(brokenAt.has(id) ? [chain.breaks.find((b) => b.systemId === id)!.kind === "end" ? "the documented chain stops here: shipments and customers must be found another way" : "not a source system: ask where the number comes from"] : []),
      ...(s && !s.custodianRoleId ? ["no custodian named for this system"] : []),
    ];
    const layer = s?.layer ?? "";
    const question = i === 0
      ? `Which ${cde?.name ?? "records"} for ${lotText}${sinceText} came in, and from which supplier or line?`
      : layer === "Consumption"
        ? `Where did ${lotText}${sinceText} go: which shipments, customers or reports?`
        : `Which records for ${lotText}${sinceText} passed through, and what did they become (split, merged, relabelled)?`;
    return { step: i + 1, systemId: id, system: s?.name ?? id, layer, custodian: who(m, s?.custodianRoleId), owner: who(m, cde?.ownerRoleId), question, risk: risks.join("; ") };
  });
}

/** Change-log area for recorded recall drills, so the evidence sits next to every other change. */
export const DRILL_AREA = "Recall drills";

/** A change-log entry recording that a recall drill was run: which element, which lot, how many systems and weak spots. */
export function recallDrillEntry(m: ModelState, cdeId: string, lot: string, since: string, at = new Date().toISOString()): AuditEntry {
  const rows = recallCallList(m, cdeId, lot, since);
  const weak = rows.filter((r) => r.risk);
  const name = m.cdes.find((c) => c.id === cdeId)?.name ?? cdeId;
  const parts = [
    since ? `since ${since}` : "",
    `${rows.length} ${rows.length === 1 ? "system" : "systems"} to query`,
    weak.length ? `${weak.length} weak ${weak.length === 1 ? "spot" : "spots"}: ${weak.map((r) => r.system).join(", ")}` : "no weak spot",
  ].filter(Boolean);
  return { id: newId("aud"), at, version: m.version, kind: "change", area: DRILL_AREA, action: "added", label: `${name}${lot.trim() ? ` · lot ${lot.trim()}` : ""}`, detail: parts.join(" · ") };
}

/** Recorded drills, newest first. */
export const recallDrills = (m: ModelState): AuditEntry[] => (m.auditLog ?? []).filter((e) => e.area === DRILL_AREA).slice().reverse();

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** One line for the report and the blueprint: the last drill, or that none is on record. */
export function recallDrillLine(m: ModelState): string {
  const last = recallDrills(m)[0];
  if (!last) return "no recall drill recorded yet";
  const weak = /(\d+) weak spots?/.exec(last.detail ?? "")?.[1];
  return `last recall drill ${day(last.at)}: ${last.label}, ${weak ? `${weak} weak ${weak === "1" ? "spot" : "spots"}` : "no weak spot"}`;
}

const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** A self-contained, one-page printable call list for a recall drill (same rows as the CSV). */
export function recallPrintHtml(opts: { company: string; cdeName: string; lot: string; since: string; rows: RecallCall[]; printedAt?: string }): string {
  const { company, cdeName, lot, since, rows } = opts;
  const printed = opts.printedAt ?? new Date().toISOString().slice(0, 10);
  const weak = rows.filter((r) => r.risk).length;
  const scope = [lot.trim() ? `lot ${lot.trim()}` : "any lot", since ? `since ${since}` : ""].filter(Boolean).join(", ");
  const body = rows.map((r) => `<tr${r.risk ? ' class="weak"' : ""}><td class="n">${r.step}</td><td><b>${esc(r.system)}</b><br><span class="m">${esc(r.layer)}</span></td><td>${esc(r.custodian)}</td><td>${esc(r.owner)}</td><td>${esc(r.question)}${r.risk ? `<br><span class="w">Watch out: ${esc(r.risk)}</span>` : ""}</td><td class="c"></td></tr>`).join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Recall call list: ${esc(cdeName)}</title><style>
@page{size:A4 landscape;margin:12mm}body{font:11px/1.4 system-ui,sans-serif;color:#111;margin:0}h1{font-size:16px;margin:0 0 2px}p{margin:0 0 8px}.m{color:#555}
table{width:100%;border-collapse:collapse}th,td{border:1px solid #bbb;padding:4px 6px;vertical-align:top;text-align:left}th{background:#f2f2f2}.n{width:18px;text-align:right}.c{width:90px}
tr.weak td{background:#fff4f4}.w{color:#a00}footer{margin-top:8px;color:#555}@media screen{body{padding:16px}}</style></head><body>
<h1>Recall call list: ${esc(cdeName)}</h1>
<p>${esc(company)} · ${esc(scope)} · ${rows.length} ${rows.length === 1 ? "system" : "systems"} to query, ${weak} with a known weak spot · printed ${esc(printed)}</p>
<table><thead><tr><th>#</th><th>System</th><th>Who runs it</th><th>Who answers for the data</th><th>Ask</th><th>Called / answer</th></tr></thead><tbody>${body}</tbody></table>
<footer>Query the systems in this order. Note who you reached and what they found, then record the drill in Governance OS.</footer></body></html>`;
}
