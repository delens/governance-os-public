import type { ModelState, Role } from "../types";

export const getRole = (m: ModelState, id?: string | null): Role | undefined => (id ? m.roles.find((r) => r.id === id) : undefined);
/** Deliberate vacancy: nobody holds the post, and it is not a starter template waiting for a name. */
export const isVacant = (r?: Role) => !r || (!r.holder && r.template !== true);
/** True when a role exists but no person is named yet (template or vacant). */
export const needsPerson = (r?: Role) => Boolean(r && !r.holder);
export const roleLabel = (m: ModelState, id?: string | null): string => {
  const r = getRole(m, id);
  if (!r) return "—";
  if (r.holder) return `${r.name} — ${r.holder}`;
  if (r.template) return `${r.name} — Assign a person`;
  return `${r.name} (vacant)`;
};
export const roleTriggerLabel = (r?: Role | null): string => {
  if (!r) return "Choose a role";
  if (r.holder) return `${r.name} — ${r.holder}`;
  if (r.template) return `${r.name} — Assign a person`;
  return `${r.name} (vacant)`;
};
export const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
export const COMPLIANCE_WINDOW_HOURS = 120;

/** The company name used in generated documents: the demo company, or a neutral label for a model the person started. */
export const companyLabel = (m: ModelState): string => m.orgName?.trim() || (m.kind === "own" ? "Your company" : "Halvard Group");

/**
 * Roles to prefill when something new is created: the governance lead and the sponsor when they
 * still exist, otherwise the first roles in the model. Empty strings when the model has no roles.
 */
export function defaultRoleIds(m: ModelState): { owner: string; escalation: string } {
  const has = (id: string) => m.roles.some((r) => r.id === id);
  const owner = has("r-hodg") ? "r-hodg" : m.roles[0]?.id ?? "";
  const escalation = has("r-cdo") && owner !== "r-cdo" ? "r-cdo" : m.roles.find((r) => r.id !== owner)?.id ?? owner;
  return { owner, escalation };
}

/** The team that runs data governance, as named in the model. */
export const officeLabel = (m: ModelState): string => m.officeName?.trim() || (m.kind === "own" ? "Data governance office" : "Enterprise Data Office");

/** File-name friendly version of the company name, e.g. "acme-ltd". */
export const fileSlug = (m: ModelState): string =>
  companyLabel(m).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "governance";
