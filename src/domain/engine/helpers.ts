import type { ModelState, Role } from "../types";

export const getRole = (m: ModelState, id?: string | null): Role | undefined => (id ? m.roles.find((r) => r.id === id) : undefined);
export const isVacant = (r?: Role) => !r || !r.holder;
export const roleLabel = (m: ModelState, id?: string | null): string => {
  const r = getRole(m, id);
  if (!r) return "—";
  return `${r.name} – ${r.holder ?? "VACANT"}`;
};
export const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
export const COMPLIANCE_WINDOW_HOURS = 120;
