import type { Domain, ModelState, Role } from "../types";

/** Keywords that say which business domain a data source belongs to. Order matters: first match wins. */
const DOMAIN_WORDS: [Domain, RegExp][] = [
  ["HR", /\b(employee|staff|hr|payroll|personnel|recruit|candidate|workforce|people)\w*/i],
  ["Customer", /\b(customer|client|crm|contact|consumer|complaint|loyalty)\w*/i],
  ["Supply Chain", /\b(supplier|vendor|procure|purchas|inventory|logistic|warehouse|shipment)\w*/i],
  ["Finance", /\b(financ|ledger|invoice|accounting|payment|tax|budget|treasury)\w*/i],
  ["Sales", /\b(sales|order|pricing|quote|opportunit|pipeline)\w*/i],
  ["Operations", /\b(production|plant|batch|maintenance|machine|quality inspection|shop floor)\w*/i],
];

export function domainForSource(text: string): Domain | undefined {
  return DOMAIN_WORDS.find(([, re]) => re.test(text))?.[0];
}

export interface OwnerHint {
  domain: Domain;
  /** The business owner to suggest, when the model has one. */
  suggest?: Role;
  message: string;
}

/**
 * Suggest the business data owner for an AI data source, e.g. the HR owner for "Employee records".
 * Returns undefined when the domain cannot be read from the name or the current owner already fits.
 */
export function aiSourceOwnerHint(m: ModelState, source: string, systemId: string | null, ownerRoleId: string | null): OwnerHint | undefined {
  const sysName = m.systems.find((s) => s.id === systemId)?.name ?? "";
  const domain = domainForSource(`${source} ${sysName}`);
  if (!domain) return undefined;
  const ownerBodies = new Set(m.bodies.filter((b) => b.type === "domain_owner").map((b) => b.id));
  const current = m.roles.find((r) => r.id === ownerRoleId);
  if (current && current.domain === domain && ownerBodies.has(current.bodyId)) return undefined;
  const candidates = m.roles.filter((r) => r.domain === domain && ownerBodies.has(r.bodyId));
  const suggest = candidates.find((r) => r.holder) ?? candidates[0];
  if (suggest) {
    return { domain, suggest, message: `This looks like ${domain} data. Its business owner is usually the ${suggest.name}${suggest.holder ? ` (${suggest.holder})` : " (no one named yet)"}, not the governance office.` };
  }
  return { domain, message: `This looks like ${domain} data, and the model has no ${domain} data owner yet. Add one under Roles so a business owner decides how AI may use it.` };
}
