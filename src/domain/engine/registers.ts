import type { CodeList, DataSystem, MasterEntity, ModelState, ProcessingActivity, Weakness } from "../types";
import { getRole, isVacant } from "./helpers";
import { newId } from "./ids";

const DAY = 86400000;

export const masterEntities = (m: ModelState): MasterEntity[] => m.masterEntities ?? [];
export const codeLists = (m: ModelState): CodeList[] => m.codeLists ?? [];
export const processingActivities = (m: ModelState): ProcessingActivity[] => m.processingActivities ?? [];

export const codeListOverdue = (c: CodeList, now = Date.now()): boolean => !!c.reviewDue && Date.parse(c.reviewDue) < now;
export const duplicatesOverTolerance = (e: MasterEntity): boolean => e.duplicatePct > e.duplicateTolerancePct;

/** Systems flagged as holding personal data that no processing record lists. */
export function personalDataSystemsWithoutRecord(m: ModelState): DataSystem[] {
  const covered = new Set(processingActivities(m).flatMap((a) => a.systemIds));
  return (m.systems ?? []).filter((s) => s.personalData && !covered.has(s.id));
}

/** Processing activities per system id, for the catalogue and the registers page. */
export function activitiesBySystem(m: ModelState): Map<string, ProcessingActivity[]> {
  const out = new Map<string, ProcessingActivity[]>();
  for (const a of processingActivities(m)) for (const id of a.systemIds) out.set(id, [...(out.get(id) ?? []), a]);
  return out;
}

const owned = (m: ModelState, id: string | null | undefined) => !!id && !!getRole(m, id) && !isVacant(getRole(m, id));

/** Checks on the master data, reference data and processing registers. */
export function registerWeaknesses(m: ModelState, now = Date.now()): Omit<Weakness, "id">[] {
  const out: Omit<Weakness, "id">[] = [];
  const sys = (id: string | null | undefined) => (m.systems ?? []).find((s) => s.id === id);
  for (const e of masterEntities(m)) {
    if (!sys(e.systemOfRecordId))
      out.push({ category: "Master data", severity: "high", title: `Master entity "${e.name}" has no system of record`, evidence: "No system is named as the place whose version wins.", impact: "Each system keeps its own version; reports disagree on how many customers, suppliers or materials exist.", fix: "Name the system of record for the entity.", link: { to: "/registers", tab: "master" } });
    if (!owned(m, e.ownerRoleId))
      out.push({ category: "Master data", severity: "high", title: `Master entity "${e.name}" has no named owner`, evidence: e.ownerRoleId ? `${getRole(m, e.ownerRoleId)?.name ?? e.ownerRoleId} is vacant.` : "No owner role is set.", impact: "Nobody decides on match rules, merges or which source wins.", fix: "Name a business owner for the entity.", link: { to: "/registers", tab: "master" } });
    if (!e.matchRule.trim() || !e.survivorship.trim())
      out.push({ category: "Master data", severity: "medium", title: `Master entity "${e.name}" has no ${!e.matchRule.trim() ? "match rule" : "survivorship rule"}`, evidence: !e.matchRule.trim() ? "It is not written down how two records are recognised as the same." : "It is not written down which value wins when sources disagree.", impact: "Merges depend on who does them, so duplicates come back.", fix: "Write the match and survivorship rules and have the owner approve them.", link: { to: "/registers", tab: "master" } });
    if (duplicatesOverTolerance(e))
      out.push({ category: "Master data", severity: "medium", title: `Duplicates in "${e.name}" above tolerance`, evidence: `${e.duplicatePct}% duplicates vs ${e.duplicateTolerancePct}% accepted by the owner.`, impact: "Duplicate records split history, credit limits and stock across copies.", fix: "Run a merge campaign and fix the source that creates duplicates.", link: { to: "/registers", tab: "master" } });
  }
  for (const c of codeLists(m)) {
    if (!owned(m, c.ownerRoleId))
      out.push({ category: "Reference data", severity: "medium", title: `Code list "${c.name}" has no named owner`, evidence: c.ownerRoleId ? `${getRole(m, c.ownerRoleId)?.name ?? c.ownerRoleId} is vacant.` : "No owner role is set.", impact: "Values are added locally and the same code means different things in different systems.", fix: "Name an owner and a change process for the list.", link: { to: "/registers", tab: "reference" } });
    if (codeListOverdue(c, now))
      out.push({ category: "Reference data", severity: "low", title: `Code list "${c.name}" is past its review date`, evidence: `Review was due ${c.reviewDue.slice(0, 10)}.`, impact: "Retired or missing values go unnoticed.", fix: "Review the list against its standard and record the date.", link: { to: "/registers", tab: "reference" } });
  }
  for (const s of personalDataSystemsWithoutRecord(m))
    out.push({ category: "Personal data", severity: "high", title: `"${s.name}" holds personal data but no processing record lists it`, evidence: "The system is flagged as holding personal data; no GDPR Article 30 record names it.", impact: "The organisation cannot show what it does with this personal data, why, and for how long.", fix: "Add the system to an existing processing record or create one.", link: { to: "/registers", tab: "processing" } });
  for (const a of processingActivities(m)) {
    const missing = [
      !a.purpose.trim() && "purpose", a.lawfulBasis === "not-set" && "lawful basis", !a.dataSubjects.trim() && "data subjects", !a.dataCategories.trim() && "data categories",
      !a.retention.trim() && "retention", !a.security.trim() && "security measures",
    ].filter(Boolean) as string[];
    if (missing.length)
      out.push({ category: "Personal data", severity: missing.includes("lawful basis") || missing.includes("purpose") ? "high" : "medium", title: `Processing record "${a.name}" is incomplete`, evidence: `Missing: ${missing.join(", ")}.`, impact: "An Article 30 record without these fields will not satisfy a supervisory authority.", fix: "Complete the record with its owner.", link: { to: "/registers", tab: "processing" } });
    if (a.dpia === "needed")
      out.push({ category: "Personal data", severity: "high", title: `DPIA needed for "${a.name}" but not done`, evidence: "The record says a data protection impact assessment is needed.", impact: "High-risk processing without a DPIA breaches GDPR Article 35.", fix: "Run the DPIA with the DPO before the processing continues or changes.", link: { to: "/protect" } });
    if (!a.systemIds.length)
      out.push({ category: "Personal data", severity: "low", title: `Processing record "${a.name}" names no system`, evidence: "No system is linked.", impact: "Access, retention and deletion cannot be checked where the data lives.", fix: "Link the systems that carry the processing.", link: { to: "/registers", tab: "processing" } });
  }
  return out;
}

export function newMasterEntity(): MasterEntity {
  return { id: newId("me"), name: "New master entity", domain: "Customer", systemOfRecordId: null, hubSystemId: null, consumerSystemIds: [], ownerRoleId: null, stewardRoleId: null, cdeIds: [], matchRule: "", survivorship: "", records: 0, duplicatePct: 0, duplicateTolerancePct: 1 };
}

export function newCodeList(): CodeList {
  const today = new Date().toISOString().slice(0, 10);
  const next = new Date(Date.now() + 365 * DAY).toISOString().slice(0, 10);
  return { id: newId("cl"), name: "New code list", standard: "Internal", ownerRoleId: null, systemId: null, values: 0, cdeIds: [], changeProcess: "", lastReviewed: today, reviewDue: next };
}

export function newProcessingActivity(): ProcessingActivity {
  return { id: newId("pa"), name: "New processing activity", purpose: "", lawfulBasis: "not-set", dataSubjects: "", dataCategories: "", recipients: "", transfers: "None", retention: "", security: "", systemIds: [], ownerRoleId: null, dpia: "not-assessed" };
}

/** Removes references to a deleted system or CDE from every register. */
export function dropFromRegisters(m: ModelState, ref: { systemId?: string; cdeId?: string }): void {
  for (const e of m.masterEntities ?? []) {
    if (ref.systemId) {
      if (e.systemOfRecordId === ref.systemId) e.systemOfRecordId = null;
      if (e.hubSystemId === ref.systemId) e.hubSystemId = null;
      e.consumerSystemIds = e.consumerSystemIds.filter((x) => x !== ref.systemId);
    }
    if (ref.cdeId) e.cdeIds = e.cdeIds.filter((x) => x !== ref.cdeId);
  }
  for (const c of m.codeLists ?? []) {
    if (ref.systemId && c.systemId === ref.systemId) c.systemId = null;
    if (ref.cdeId) c.cdeIds = c.cdeIds.filter((x) => x !== ref.cdeId);
  }
  for (const a of m.processingActivities ?? []) if (ref.systemId) a.systemIds = a.systemIds.filter((x) => x !== ref.systemId);
}
