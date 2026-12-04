import type { DataElement, ModelState } from "../types";

/**
 * Lineage coverage worked out from the documented flows that carry a CDE:
 * - 60 points when every Source system feeding the CDE reaches a Consumption system (30 when any branch is broken);
 * - up to 40 points for the share of those hops with a reconciliation control.
 * Undefined when no flow carries the CDE: the typed estimate stays.
 */
export function flowLineage(m: ModelState, cdeId: string): { coverage: number; hops: number; controlled: number; endToEnd: boolean } | undefined {
  const flows = (m.flows ?? []).filter((f) => f.cdeIds.includes(cdeId));
  if (!flows.length) return undefined;
  const layer = (id: string) => (m.systems ?? []).find((s) => s.id === id)?.layer;
  const next = new Map<string, string[]>();
  for (const f of flows) next.set(f.from, [...(next.get(f.from) ?? []), f.to]);
  const starts = [...new Set(flows.map((f) => f.from).filter((id) => layer(id) === "Source"))];
  // Every source that feeds this CDE must reach a Consumption system; one orphaned source branch means the chain is broken.
  const reachesConsumption = (start: string): boolean => {
    const seen = new Set<string>();
    const stack = [start];
    while (stack.length) {
      const id = stack.pop()!;
      if (seen.has(id)) continue;
      seen.add(id);
      if (layer(id) === "Consumption") return true;
      stack.push(...(next.get(id) ?? []));
    }
    return false;
  };
  const endToEnd = starts.length > 0 && starts.every(reachesConsumption);
  const controlled = flows.filter((f) => f.controlled).length;
  const coverage = Math.round((endToEnd ? 60 : 30) + (40 * controlled) / flows.length);
  return { coverage, hops: flows.length, controlled, endToEnd };
}

/** Writes the flow-based coverage into each CDE that has flows and marks where the number came from. */
export function syncLineage(m: ModelState): void {
  for (const c of m.cdes) {
    const l = flowLineage(m, c.id);
    if (l) { c.lineageCoverage = l.coverage; c.lineageSource = "flows"; }
    else if (c.lineageSource === "flows") c.lineageSource = "estimate";
  }
}

export const lineageExplained = (m: ModelState, c: DataElement): string => {
  const l = flowLineage(m, c.id);
  if (!l) return `${c.lineageCoverage}% (estimate: no documented flow carries this CDE yet)`;
  return `${l.coverage}% from ${l.hops} documented hop${l.hops === 1 ? "" : "s"}: ${l.endToEnd ? "source to report traced" : "chain from source to report not complete"}, ${l.controlled} of ${l.hops} with a reconciliation control`;
};

/** Pure version for loading and upgrading models. */
export function withSyncedLineage(m: ModelState): ModelState {
  if (!Array.isArray(m.cdes) || !Array.isArray(m.flows)) return m;
  const n = { ...m, cdes: m.cdes.map((c) => ({ ...c })) };
  syncLineage(n);
  // Keep the same object when nothing moved, so an up-to-date model is returned untouched.
  const changed = n.cdes.some((c, i) => c.lineageCoverage !== m.cdes[i]!.lineageCoverage || c.lineageSource !== m.cdes[i]!.lineageSource);
  return changed ? n : m;
}
