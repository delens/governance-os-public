import type { DataFlow, DataSystem, ModelState } from "../types";
import type { RoleReference } from "./roles";
import { dropFromRegisters } from "./registers";
import { newId } from "./ids";

/** Lineage hops that start or end at a system. A system with hops cannot be deleted. */
export function systemReferences(m: ModelState, id: string): RoleReference[] {
  const name = (sid: string) => m.systems.find((s) => s.id === sid)?.name ?? sid;
  return m.flows.filter((f) => f.from === id || f.to === id).map((f) => ({ kind: "Lineage hop", label: `${name(f.from)} → ${name(f.to)}` }));
}

export function newSystem(): DataSystem {
  return { id: newId("sys"), name: "New system", layer: "Source", tech: "", kind: "other", personalData: false, nis2Status: "not-assessed", custodianRoleId: null, recoveryTested: false, classification: "Internal" };
}

/** Call only when systemReferences is empty. AI data rules that named the system keep their source name and lose the link. */
export function removeSystemFrom(m: ModelState, id: string): void {
  m.systems = m.systems.filter((s) => s.id !== id);
  (m.aiRules ?? []).forEach((a) => { if (a.systemId === id) a.systemId = null; });
  dropFromRegisters(m, { systemId: id });
}

/** Why a hop cannot be added, or null. */
export function hopProblem(m: ModelState, from: string, to: string): string | null {
  if (!from || !to) return "Pick both systems.";
  if (from === to) return "A hop goes between two different systems.";
  if (!m.systems.some((s) => s.id === from) || !m.systems.some((s) => s.id === to)) return "Both systems must exist.";
  return null;
}

/** Record that a critical data element travels from one system to another. Reuses an existing hop between the same systems. */
export function addHop(m: ModelState, cdeId: string, from: string, to: string, mode: DataFlow["mode"]): void {
  if (hopProblem(m, from, to)) return;
  const existing = m.flows.find((f) => f.from === from && f.to === to);
  if (existing) { if (!existing.cdeIds.includes(cdeId)) existing.cdeIds.push(cdeId); return; }
  m.flows.push({ id: newId("flow"), from, to, cdeIds: [cdeId], mode, controlled: false });
}

/** Stop recording an element on a hop; the hop goes when it carries nothing. */
export function removeHop(m: ModelState, flowId: string, cdeId: string): void {
  const f = m.flows.find((x) => x.id === flowId);
  if (!f) return;
  f.cdeIds = f.cdeIds.filter((c) => c !== cdeId);
  if (!f.cdeIds.length) m.flows = m.flows.filter((x) => x.id !== flowId);
}
