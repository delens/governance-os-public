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
