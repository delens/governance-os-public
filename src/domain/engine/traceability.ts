import type { DataFlow, DataSystem, ModelState, Weakness } from "../types";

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
