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

/** The company name used in generated documents: the demo company, or a neutral label for a model the person started. */
export const companyLabel = (m: ModelState): string => m.orgName?.trim() || (m.kind === "own" ? "Your company" : "Halvard Group");

/** The team that runs data governance, as named in the model. */
export const officeLabel = (m: ModelState): string => m.officeName?.trim() || (m.kind === "own" ? "Data governance office" : "Enterprise Data Office");

/** File-name friendly version of the company name, e.g. "acme-ltd". */
export const fileSlug = (m: ModelState): string =>
  companyLabel(m).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "governance";
