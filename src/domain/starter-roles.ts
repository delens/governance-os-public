import type { Domain, GovernanceBody, ModelState, Role } from "./types";
import { newId } from "@/domain/engine/ids";

export const ROLE_NAME_MAX = 80;
export const PERSON_NAME_MAX = 80;

/** Mid-size company starter roles. Ids are stable so existing pointers keep working. */
export const STARTER_ROLES: Role[] = [
  { id: "r-cdo", name: "Chief Data Officer", bodyId: "b-council", holder: null, capacity: 0, template: true },
  { id: "r-hodg", name: "Data Governance Lead", bodyId: "b-cdo", holder: null, capacity: 0, backupRoleId: "r-cdo", template: true },
  { id: "r-sales-owner", name: "Data Owner — Sales", bodyId: "b-owners", holder: null, domain: "Sales", capacity: 0, backupRoleId: "r-hodg", template: true },
  { id: "r-fin-owner", name: "Data Owner — Finance", bodyId: "b-owners", holder: null, domain: "Finance", capacity: 0, backupRoleId: "r-hodg", template: true },
  { id: "r-ops-owner", name: "Data Owner — Operations", bodyId: "b-owners", holder: null, domain: "Operations", capacity: 0, backupRoleId: "r-hodg", template: true },
  { id: "r-hr-owner", name: "Data Owner — HR", bodyId: "b-owners", holder: null, domain: "HR", capacity: 0, backupRoleId: "r-hodg", template: true },
  { id: "r-sales-steward", name: "Data Steward — Sales", bodyId: "b-stewards", holder: null, domain: "Sales", capacity: 0, backupRoleId: "r-sales-owner", template: true },
  { id: "r-fin-steward", name: "Data Steward — Finance", bodyId: "b-stewards", holder: null, domain: "Finance", capacity: 0, backupRoleId: "r-fin-owner", template: true },
  { id: "r-ops-steward", name: "Data Steward — Operations", bodyId: "b-stewards", holder: null, domain: "Operations", capacity: 0, backupRoleId: "r-ops-owner", template: true },
  { id: "r-hr-steward", name: "Data Steward — HR", bodyId: "b-stewards", holder: null, domain: "HR", capacity: 0, backupRoleId: "r-hr-owner", template: true },
  { id: "r-custodian", name: "Data Custodian (IT system owner)", bodyId: "b-custodians", holder: null, domain: "IT", capacity: 0, backupRoleId: "r-infosec", template: true },
  { id: "r-dpo", name: "Data Protection Officer", bodyId: "b-cdo", holder: null, capacity: 0, backupRoleId: "r-cdo", template: true },
  { id: "r-infosec", name: "Information Security Lead", bodyId: "b-custodians", holder: null, domain: "IT", capacity: 0, backupRoleId: "r-cdo", template: true },
  { id: "r-ai-lead", name: "AI / Analytics Lead", bodyId: "b-cdo", holder: null, capacity: 0, backupRoleId: "r-hodg", template: true },
  { id: "r-process", name: "Process Owner", bodyId: "b-owners", holder: null, capacity: 0, backupRoleId: "r-hodg", template: true },
];

/** Neutral governance bodies for an own model. Same ids as the demo, no company-specific names. */
export const STARTER_BODIES: GovernanceBody[] = [
  { id: "b-council", name: "Data Governance Council", type: "council", description: "Executive decision body: approves policy and standards, sets priorities and resolves escalations.", members: 0, cadence: "Monthly" },
  { id: "b-cdo", name: "Data Governance Office", type: "cdo_office", description: "Runs the framework, maintains policy, standards, glossary and metadata, and coordinates stewardship.", parentId: "b-council", members: 0, cadence: "Weekly" },
  { id: "b-owners", name: "Domain Data Owners", type: "domain_owner", description: "Senior business owners accountable for their domain's data: definitions, quality, access and remediation priorities.", parentId: "b-cdo", members: 0, cadence: "Monthly" },
  { id: "b-stewards", name: "Data Stewards", type: "steward", description: "Day-to-day care of definitions, quality rules, issue root cause and lineage evidence.", parentId: "b-owners", members: 0, cadence: "Weekly" },
  { id: "b-custodians", name: "Data Custodians (IT)", type: "custodian", description: "Technical custody of platforms, pipelines, access controls and technical lineage. Accountability stays with the business owner.", parentId: "b-cdo", members: 0, cadence: "Weekly" },
  { id: "b-dq", name: "Data Quality Team", type: "dq_team", description: "Quality rule library, monitoring and issue management.", parentId: "b-cdo", members: 0, cadence: "Weekly" },
];

export type RoleGroupId = "leadership" | "office" | "owners" | "stewards" | "specialists";

export const ROLE_GROUPS: { id: RoleGroupId; label: string }[] = [
  { id: "leadership", label: "Leadership" },
  { id: "office", label: "Governance office" },
  { id: "owners", label: "Data owners" },
  { id: "stewards", label: "Data stewards" },
  { id: "specialists", label: "Specialists & IT" },
];

export function roleGroupId(r: Role, m?: ModelState): RoleGroupId {
  if (r.id === "r-cdo") return "leadership";
  if (r.id === "r-hodg" || r.id === "r-dpo" || r.id === "r-ai-lead") return "office";
  const body = m?.bodies.find((b) => b.id === r.bodyId);
  const t = body?.type;
  if (t === "council") return "leadership";
  if (t === "cdo_office") return "office";
  if (t === "domain_owner") return "owners";
  if (t === "steward") return "stewards";
  return "specialists";
}

export function missingStarterRoles(m: ModelState): Role[] {
  const have = new Set(m.roles.map((r) => r.id));
  return STARTER_ROLES.filter((r) => !have.has(r.id));
}

/** Thin own models (the old two vacant roles) should be offered the starter pack. */
export function needsStarterRoleOffer(m: ModelState): boolean {
  if (m.kind !== "own" || m.starterRolesDeclined) return false;
  return m.roles.length < 5 && missingStarterRoles(m).length > 0;
}

/**
 * Add any missing starter roles and their bodies. Existing roles are kept as they are,
 * except an unnamed role that matches a starter id is marked as a template (not vacant).
 * Never copies demo people or other demo records.
 */
export function applyStarterRoles(m: ModelState): void {
  const byId = new Map(STARTER_BODIES.map((b) => [b.id, b]));
  for (const b of STARTER_BODIES) {
    if (!m.bodies.some((x) => x.id === b.id)) m.bodies.push(structuredClone(b));
  }
  for (const r of m.roles) {
    if (!r.holder && STARTER_ROLES.some((s) => s.id === r.id)) r.template = true;
  }
  const have = new Set(m.roles.map((r) => r.id));
  for (const r of STARTER_ROLES) {
    if (!have.has(r.id)) {
      const role = structuredClone(r);
      if (!m.bodies.some((b) => b.id === role.bodyId)) {
        const body = byId.get(role.bodyId);
        if (body) m.bodies.push(structuredClone(body));
      }
      m.roles.push(role);
    }
  }
  delete m.starterRolesDeclined;
}

export function declineStarterRoles(m: ModelState): void {
  m.starterRolesDeclined = true;
}

export function addRoleTo(
  m: ModelState,
  input: { name: string; bodyId?: string; holder?: string; domain?: Domain; backupRoleId?: string },
): Role | null {
  const name = input.name.trim().slice(0, ROLE_NAME_MAX);
  if (!name) return null;
  const holder = input.holder?.trim().slice(0, PERSON_NAME_MAX) || null;
  const role: Role = {
    id: newId("r-new"),
    name,
    bodyId: input.bodyId && m.bodies.some((b) => b.id === input.bodyId) ? input.bodyId : (m.bodies[0]?.id ?? ""),
    holder,
    capacity: holder ? 50 : 0,
  };
  if (!holder) role.template = true;
  if (input.domain) role.domain = input.domain;
  if (input.backupRoleId && m.roles.some((r) => r.id === input.backupRoleId)) role.backupRoleId = input.backupRoleId;
  m.roles.push(role);
  return role;
}

export function assignPerson(m: ModelState, roleId: string, name: string): boolean {
  const r = m.roles.find((x) => x.id === roleId);
  if (!r) return false;
  const holder = name.trim().slice(0, PERSON_NAME_MAX);
  if (!holder) return false;
  r.holder = holder;
  if (r.capacity === 0) r.capacity = 50;
  delete r.template;
  return true;
}

export function markRoleVacant(m: ModelState, roleId: string): boolean {
  const r = m.roles.find((x) => x.id === roleId);
  if (!r) return false;
  r.holder = null;
  r.capacity = 0;
  delete r.template;
  return true;
}

export function clearPersonToTemplate(m: ModelState, roleId: string): boolean {
  const r = m.roles.find((x) => x.id === roleId);
  if (!r) return false;
  r.holder = null;
  r.template = true;
  r.capacity = 0;
  return true;
}
