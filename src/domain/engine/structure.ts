import { SCENARIOS } from "../scenarios";
import type { BodyType, GovernanceBody, ModelState, Process } from "../types";
import type { RoleReference } from "./roles";
import { newId } from "./ids";

export const BODY_TYPES: { id: BodyType; label: string }[] = [
  { id: "council", label: "Council or board" },
  { id: "cdo_office", label: "Data office" },
  { id: "domain_owner", label: "Domain owners" },
  { id: "steward", label: "Stewards" },
  { id: "custodian", label: "Custodians (IT)" },
  { id: "dq_team", label: "Data quality team" },
  { id: "other", label: "Other" },
];

/** What still sits in a body: its roles and the bodies that report to it. */
export function bodyReferences(m: ModelState, id: string): RoleReference[] {
  return [
    ...m.roles.filter((r) => r.bodyId === id).map((r) => ({ kind: "Role", label: r.name })),
    ...m.bodies.filter((b) => b.parentId === id).map((b) => ({ kind: "Reporting body", label: b.name })),
  ];
}

/** Ids of a body and every body below it (a body cannot report to itself or its children). */
export function bodyAndDescendants(m: ModelState, id: string): Set<string> {
  const out = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const b of m.bodies) if (b.parentId && out.has(b.parentId) && !out.has(b.id)) { out.add(b.id); grew = true; }
  }
  return out;
}

export function newBody(m: ModelState): GovernanceBody {
  const parent = m.bodies.find((b) => !b.parentId);
  return { id: newId("b-new"), name: "New body", type: "other", description: "", members: 0, cadence: "Monthly", ...(parent ? { parentId: parent.id } : {}) };
}

/** Call only when bodyReferences is empty. */
export function removeBodyFrom(m: ModelState, id: string): void {
  m.bodies = m.bodies.filter((b) => b.id !== id);
}

/** What depends on a process: workflows, controls and the built-in stress-test scenarios. */
export function processReferences(m: ModelState, id: string): RoleReference[] {
  return [
    ...m.workflows.filter((w) => w.processId === id).map((w) => ({ kind: "Workflow", label: w.name })),
    ...m.controls.filter((c) => c.linkedProcessId === id).map((c) => ({ kind: "Control", label: c.name })),
    ...SCENARIOS.filter((s) => s.processId === id).map((s) => ({ kind: "Stress-test scenario", label: s.title })),
  ];
}

export function newProcess(): Process {
  return { id: newId("p-new"), name: "New process", description: "", regulatory: false };
}

/** Call only when processReferences is empty. Also drops the process's RACI row. */
export function removeProcessFrom(m: ModelState, id: string): void {
  m.processes = m.processes.filter((p) => p.id !== id);
  delete m.raci[id];
}
