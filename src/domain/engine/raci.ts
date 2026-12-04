import type { ModelState } from "../types";
import { getRole, isVacant } from "./helpers";

export type RaciStatus = "OK" | "Multiple A" | "No A" | "No R" | "R is vacant";

export interface RaciCheck { status: RaciStatus; issues: RaciStatus[]; aRoles: string[]; rRoles: string[]; filledR: string[] }

export function checkRaciRow(m: ModelState, processId: string): RaciCheck {
  const row = m.raci[processId] ?? {};
  const aRoles = Object.entries(row).filter(([, v]) => v === "A").map(([k]) => k);
  const rRoles = Object.entries(row).filter(([, v]) => v === "R").map(([k]) => k);
  const filledR = rRoles.filter((id) => !isVacant(getRole(m, id)));
  const issues: RaciStatus[] = [];
  if (aRoles.length > 1) issues.push("Multiple A");
  if (aRoles.length === 0) issues.push("No A");
  if (rRoles.length === 0) issues.push("No R");
  else if (filledR.length === 0) issues.push("R is vacant");
  return { status: issues[0] ?? "OK", issues, aRoles, rRoles, filledR };
}

export const RACI_MEANING: Record<"R" | "A" | "C" | "I", string> = {
  R: "Does the work",
  A: "Answers for the outcome",
  C: "Consulted before decisions",
  I: "Told about the result",
};

export interface RaciAssignment { roleId: string; roleName: string; value: "R" | "A" | "C" | "I"; reasons: string[]; warning: string | null }

const ORDER = { A: 0, R: 1, C: 2, I: 3 } as const;

/**
 * The people on one process, A first, with plain reasons derived from the model
 * (what the letter means, which body the role sits in, its domain and who holds it).
 */
export function raciAssignments(m: ModelState, processId: string): RaciAssignment[] {
  const row = m.raci[processId] ?? {};
  const check = checkRaciRow(m, processId);
  const out: RaciAssignment[] = [];
  for (const [roleId, v] of Object.entries(row)) {
    if (!v) continue;
    const role = getRole(m, roleId);
    if (!role) continue;
    const body = m.bodies.find((b) => b.id === role.bodyId);
    const reasons = [RACI_MEANING[v]];
    if (body) reasons.push(`Sits in ${body.name}`);
    if (role.domain) reasons.push(`${role.domain} domain`);
    reasons.push(role.holder ? `Held by ${role.holder}` : role.template ? "Person not named yet" : "Vacant");
    let warning: string | null = null;
    if (v === "A" && check.aRoles.length > 1) warning = "One of several roles marked A. Keep exactly one.";
    else if (v === "R" && isVacant(role)) warning = "Nobody holds this role, so the work may not get done.";
    out.push({ roleId, roleName: role.name, value: v, reasons, warning });
  }
  return out.sort((a, b) => ORDER[a.value] - ORDER[b.value] || a.roleName.localeCompare(b.roleName));
}
