import type { CodeList, DataContract, DataFlow, DataSystem, MasterAttribute, MasterEntity, ModelState, ProcessingActivity, ReportAsset, RetentionRule, Weakness, PolicyException } from "../types";
import { SURVIVORSHIP_RULES } from "../types";
import { ruleBreaches } from "./dq";
import { getRole, isVacant } from "./helpers";
import { newId } from "./ids";
import { documentReviewOverdue, documentWeaknesses } from "./documents";
import { recallDrillLine, traceabilityWeaknesses, traceChains } from "./traceability";

const DAY = 86400000;

export const masterEntities = (m: ModelState): MasterEntity[] => m.masterEntities ?? [];
export const codeLists = (m: ModelState): CodeList[] => m.codeLists ?? [];
export const processingActivities = (m: ModelState): ProcessingActivity[] => m.processingActivities ?? [];

export const retentionRules = (m: ModelState): RetentionRule[] => m.retentionRules ?? [];
export const policyExceptions = (m: ModelState): PolicyException[] => m.policyExceptions ?? [];
export const reportAssets = (m: ModelState): ReportAsset[] => m.reports ?? [];

export const codeListOverdue = (c: CodeList, now = Date.now()): boolean => !!c.reviewDue && Date.parse(c.reviewDue) < now;
export const duplicatesOverTolerance = (e: MasterEntity): boolean => e.duplicatePct > e.duplicateTolerancePct;
/** Key attributes whose surviving value is meant to come from a named system that is not named. */
export const attributesWithoutWinner = (e: MasterEntity): MasterAttribute[] => (e.attributes ?? []).filter((a) => a.rule === "source-priority" && !a.winnerSystemId);
/** "4 key attributes, 3 with a rule" style summary. Pure. */
export function attributeSummary(e: MasterEntity): { total: number; settled: number; required: number } {
  const list = e.attributes ?? [];
  return { total: list.length, settled: list.length - attributesWithoutWinner(e).length, required: list.filter((a) => a.required).length };
}
/** Spreadsheet cell for key attributes: "VAT number | ERP | required; Delivery address | Most recent value". Pure. */
export function formatAttributes(e: MasterEntity, systemName: (id: string) => string): string {
  return (e.attributes ?? []).filter((a) => a.name.trim()).map((a) => {
    const how = a.rule === "source-priority" ? (a.winnerSystemId ? systemName(a.winnerSystemId) : "Named system wins") : SURVIVORSHIP_RULES.find((r) => r.id === a.rule)!.label;
    return [a.name, how, ...(a.required ? ["required"] : [])].join(" | ");
  }).join("; ");
}

/** Reads the cell written by formatAttributes. Unknown systems are reported and left without a winner. Pure. */
export function parseAttributes(cell: string, systemId: (name: string) => string | null): { attributes: MasterAttribute[]; warnings: string[] } {
  const attributes: MasterAttribute[] = []; const warnings: string[] = [];
  for (const part of cell.split(";").map((x) => x.trim()).filter(Boolean)) {
    const [name, ...rest] = part.split("|").map((x) => x.trim());
    if (!name) continue;
    const a: MasterAttribute = { name, rule: "source-priority", winnerSystemId: null, required: false };
    for (const tok of rest) {
      if (!tok) continue;
      const low = tok.toLowerCase();
      if (low === "required") { a.required = true; continue; }
      if (low === "optional") continue;
      const rule = SURVIVORSHIP_RULES.find((r) => r.label.toLowerCase() === low || r.id === low);
      if (rule) { a.rule = rule.id; continue; }
      const id = systemId(tok);
      if (id) a.winnerSystemId = id; else warnings.push(`System "${tok}" for attribute "${name}" is not in the model, so no system wins it yet.`);
    }
    attributes.push(a);
  }
  return { attributes, warnings };
}

export function newMasterAttribute(): MasterAttribute {
  return { name: "", rule: "source-priority", winnerSystemId: null, required: true };
}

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
    const loose = attributesWithoutWinner(e).filter((a) => a.name.trim());
    if (loose.length)
      out.push({ category: "Master data", severity: "medium", title: `${loose.length} key attribute${loose.length === 1 ? "" : "s"} of "${e.name}" ${loose.length === 1 ? "has" : "have"} no winning system`, evidence: `${loose.map((a) => a.name).join(", ")}: the rule says a named system wins, but none is named.`, impact: "When sources disagree the merge keeps whichever value the tool meets first, so the golden record drifts.", fix: "Name the system whose value wins for each attribute, or pick another rule such as most recent value.", link: { to: "/registers", tab: "master" } });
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
    const processor = a.role === "processor";
    const missing = (processor
      ? [!a.controllerContact?.trim() && "our name and contact", !a.controllersServed?.trim() && "controllers we act for", !a.processingForControllers?.trim() && "processing done for each controller", !a.security.trim() && "security measures"]
      : [
        !a.purpose.trim() && "purpose", a.lawfulBasis === "not-set" && "lawful basis", !a.dataSubjects.trim() && "data subjects", !a.dataCategories.trim() && "data categories",
        !a.retention.trim() && "retention", !a.security.trim() && "security measures", !a.controllerContact?.trim() && "controller contact",
      ]).filter(Boolean) as string[];
    if (missing.length)
      out.push({ category: "Personal data", severity: missing.some((x) => ["lawful basis", "purpose", "controllers we act for"].includes(x)) ? "high" : "medium", title: `Processing record "${a.name}" is incomplete`, evidence: `Missing: ${missing.join(", ")}.`, impact: processor ? "A processor's record under Article 30(2) must name each controller it acts for and what it does for each." : "An Article 30 record without these fields will not satisfy a supervisory authority.", fix: "Complete the record with its owner.", link: { to: "/registers", tab: "processing" } });
    if (!processor && art9Missing(a))
      out.push({ category: "Personal data", severity: "high", title: `Special category data in "${a.name}" has no Article 9 condition`, evidence: `The record lists ${(a.specialCategories ?? "").trim()}, but no Article 9(2) condition.`, impact: "Health, union membership, biometric and similar data are banned unless an Article 9(2) condition applies.", fix: "Name the Article 9(2) condition relied on, for example 9(2)(b) for obligations in employment law.", link: { to: "/registers", tab: "processing" } });
    if (hasTransfer(a) && (a.transferSafeguard ?? "not-set") === "not-set")
      out.push({ category: "Personal data", severity: "high", title: `Transfer outside the EEA in "${a.name}" has no safeguard`, evidence: `Transfers: ${a.transfers.trim()}. No adequacy decision, contractual clauses, corporate rules or derogation is recorded.`, impact: "A transfer without a Chapter V ground is unlawful and among the most fined GDPR breaches.", fix: "Record the ground: an adequacy decision (Art. 45), standard contractual clauses or binding corporate rules (Art. 46-47), or a documented derogation (Art. 49).", link: { to: "/registers", tab: "processing" } });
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

/** Which Art. 9(2) letter a stored condition names, if any ("b" for "Art. 9(2)(b): ..."). */
export const art9Letter = (s: string | undefined): string | null => /9\(2\)\s*\(([a-j])\)/i.exec(s ?? "")?.[1]?.toLowerCase() ?? null;
/** Special categories are listed but no Art. 9(2) condition is named. */
export const art9Missing = (a: ProcessingActivity): boolean => !!a.specialCategories?.trim() && !art9Letter(a.art9Condition);

/** A transfer outside the EEA is recorded (anything other than empty or "None"). */
export const hasTransfer = (a: ProcessingActivity): boolean => !!a.transfers.trim() && !/^none\b/i.test(a.transfers.trim());

export function newProcessingActivity(): ProcessingActivity {
  return { id: newId("pa"), name: "New processing activity", purpose: "", lawfulBasis: "not-set", dataSubjects: "", dataCategories: "", recipients: "", transfers: "None", retention: "", security: "", systemIds: [], ownerRoleId: null, dpia: "not-assessed", role: "controller", controllerContact: "", dpoContact: "", specialCategories: "", art9Condition: "", transferSafeguard: "not-set" };
}

const MONTH = 30.44 * DAY;

/** Disposal is due at least yearly; a rule never run, or last run over 13 months ago, has no evidence. */
/** What the end-of-period run is called: an archive rule moves records to the archive (and deletes them later); the others dispose. */
export const disposalRunLabel = (r: Pick<RetentionRule, "action">): string => (r.action === "archive" ? "archive run" : "disposal run");

export function disposalOverdue(r: RetentionRule, now = Date.now()): boolean {
  if (r.action === "review" || r.legalHold) return false;
  return !r.lastDisposal || now - Date.parse(r.lastDisposal) > 13 * MONTH;
}

/** Report audiences where an uncertified figure is a real exposure. */
export const HIGH_STAKES: ReportAsset["audience"][] = ["board", "regulator", "external"];
export const recertificationOverdue = (r: ReportAsset, now = Date.now()) => r.status === "certified" && !!r.recertifyDue && Date.parse(r.recertifyDue) < now;

/** CDEs of a report whose business rule is below its minimum (red). */
export function failingCdesOf(m: ModelState, r: ReportAsset): string[] {
  const red = new Set(ruleBreaches(m).map((b) => b.cde.id));
  return r.cdeIds.filter((id) => red.has(id));
}

/** Flows carrying at least one CDE that feeds a report: the ones that need a data contract. */
export function criticalFlows(m: ModelState): DataFlow[] {
  const crit = new Set(m.cdes.filter((c) => c.regulatoryReports.length).map((c) => c.id));
  return (m.flows ?? []).filter((f) => f.cdeIds.some((id) => crit.has(id)));
}

export function contractGaps(c: DataContract | undefined): string[] {
  if (!c || c.status !== "agreed") return [];
  return [
    !c.producerRoleId && "producer owner", !c.consumerRoleId && "consumer owner", !c.schema.trim() && "schema",
    c.freshnessHours == null && "freshness", !c.ruleIds.length && "quality rules", !c.changeNotice.trim() && "change notice",
  ].filter(Boolean) as string[];
}

export const emptyContract = (): DataContract => ({ status: "draft", producerRoleId: null, consumerRoleId: null, schema: "", freshnessHours: null, ruleIds: [], version: "0.1", changeNotice: "" });

/** Checks on the retention schedule, the certified reports register and data contracts. */
export function lifecycleWeaknesses(m: ModelState, now = Date.now()): Omit<Weakness, "id">[] {
  const out: Omit<Weakness, "id">[] = [];
  const roleName = (id: string | null) => (id ? getRole(m, id)?.name ?? id : "");
  for (const r of retentionRules(m)) {
    if (!owned(m, r.ownerRoleId))
      out.push({ category: "Retention", severity: "medium", title: `Retention rule "${r.recordClass}" has no named owner`, evidence: r.ownerRoleId ? `${roleName(r.ownerRoleId)} is vacant.` : "No owner role is set.", impact: "Nobody approves disposal or a legal hold, so data is kept forever or deleted without authority.", fix: "Name the business owner of this class of records.", link: { to: "/registers", tab: "retention" } });
    if (disposalOverdue(r, now))
      out.push(r.action === "archive"
        ? { category: "Retention", severity: "medium", title: `No evidenced archive run for "${r.recordClass}"`, evidence: r.lastDisposal ? `Last archive run ${r.lastDisposal.slice(0, 10)}.` : "No archive run has been recorded.", impact: "Records past their active period stay in working systems instead of the archive, and nothing shows they are deleted when the period ends.", fix: "Move the records due to the archive, delete those past the full period, keep the evidence and record the date.", link: { to: "/registers", tab: "retention" } }
        : { category: "Retention", severity: "medium", title: `No evidenced disposal for "${r.recordClass}"`, evidence: r.lastDisposal ? `Last disposal run ${r.lastDisposal.slice(0, 10)}.` : "No disposal run has been recorded.", impact: "Records past their period are still held; for personal data that breaches the storage-limitation principle (GDPR Art. 5(1)(e)).", fix: "Run the disposal, keep the evidence and record the date.", link: { to: "/registers", tab: "retention" } });
    if (!r.systemIds.length)
      out.push({ category: "Retention", severity: "low", title: `Retention rule "${r.recordClass}" names no system`, evidence: "The rule is not linked to where the records live.", impact: "Disposal cannot be checked or automated.", fix: "Link the systems that hold these records.", link: { to: "/registers", tab: "retention" } });
  }
  if (retentionRules(m).length) {
    const covered = new Set(retentionRules(m).flatMap((r) => r.systemIds));
    for (const s of (m.systems ?? []).filter((x) => x.personalData && !covered.has(x.id)))
      out.push({ category: "Retention", severity: "medium", title: `"${s.name}" holds personal data but no retention rule covers it`, evidence: "No line of the retention schedule names this system.", impact: "Personal data is kept with no time limit.", fix: "Add the system to the retention rule for its records, or create one.", link: { to: "/registers", tab: "retention" } });
  }
  for (const r of reportAssets(m)) {
    const stakes = HIGH_STAKES.includes(r.audience);
    if (stakes && r.status !== "certified")
      out.push({ category: "Certified reports", severity: r.status === "in-review" ? "medium" : "high", title: `"${r.name}" goes to a ${r.audience === "board" ? "board" : r.audience === "regulator" ? "regulator" : "external audience"} without certification`, evidence: r.status === "in-review" ? "Certification is in review." : "The report has never been certified.", impact: "Figures leave the company without anyone attesting the data behind them.", fix: "Certify the report: owner sign-off on definitions, quality results and lineage of its CDEs.", link: { to: "/registers", tab: "reports" } });
    if (recertificationOverdue(r, now))
      out.push({ category: "Certified reports", severity: "medium", title: `Certification of "${r.name}" has expired`, evidence: `Recertification was due ${r.recertifyDue.slice(0, 10)}.`, impact: "The certificate no longer reflects the current data and logic.", fix: "Recertify the report.", link: { to: "/registers", tab: "reports" } });
    const failing = r.status === "certified" ? failingCdesOf(m, r) : [];
    if (failing.length)
      out.push({ category: "Certified reports", severity: "high", title: `Certified report "${r.name}" uses data below its quality minimum`, evidence: `${failing.map((id) => m.cdes.find((c) => c.id === id)?.name ?? id).join(", ")} ${failing.length === 1 ? "is" : "are"} red.`, impact: "A certified figure is built on data the owner says is not fit for use.", fix: "Fix the data or flag the figure until the rule is back above its minimum.", link: { to: "/dq-issues" } });
    if (!owned(m, r.ownerRoleId))
      out.push({ category: "Certified reports", severity: "medium", title: `Report "${r.name}" has no named owner`, evidence: r.ownerRoleId ? `${roleName(r.ownerRoleId)} is vacant.` : "No owner role is set.", impact: "Nobody can certify the report or answer for its figures.", fix: "Name the business owner of the report.", link: { to: "/registers", tab: "reports" } });
  }
  const crit = criticalFlows(m);
  const without = crit.filter((f) => f.contract?.status !== "agreed");
  if (crit.length && without.length)
    out.push({ category: "Data contracts", severity: without.length / crit.length > 0.5 ? "medium" : "low", title: `${without.length} of ${crit.length} flows carrying critical data have no agreed data contract`, evidence: "No written promise on schema, freshness and quality between the sending and receiving side.", impact: "A change upstream breaks reports downstream without warning.", fix: "Agree a contract for each flow, starting with those feeding external reports.", link: { to: "/registers", tab: "contracts" } });
  const sys = (id: string) => (m.systems ?? []).find((s) => s.id === id)?.name ?? id;
  for (const f of m.flows ?? []) {
    const gaps = contractGaps(f.contract);
    if (gaps.length)
      out.push({ category: "Data contracts", severity: "medium", title: `Contract ${sys(f.from)} → ${sys(f.to)} is agreed but incomplete`, evidence: `Missing: ${gaps.join(", ")}.`, impact: "An agreed contract without these parts cannot be checked.", fix: "Complete the contract with both owners.", link: { to: "/registers", tab: "contracts" } });
  }
  out.push(...traceabilityWeaknesses(m));
  return out;
}

export function newRetentionRule(): RetentionRule {
  return { id: newId("rr"), recordClass: "New class of records", basis: "", months: 12, trigger: "", action: "delete", systemIds: [], processingActivityIds: [], ownerRoleId: null, legalHold: false, lastDisposal: "" };
}

export function newPolicyException(m?: Pick<ModelState, "processes">): PolicyException {
  const p = m?.processes.find((x) => /policy exception/i.test(x.name));
  return { id: newId("px"), title: "New policy exception", policy: "", requesterRoleId: null, reason: "", requestedOn: new Date().toISOString().slice(0, 10), expiresOn: "", residualRisk: "medium", approverRoleId: null, status: "requested", processId: p?.id ?? null };
}

export type ExceptionCheck = "expired" | "awaiting-approval" | "approved-without-approver" | "self-approved" | "no-end-date" | "over-a-year";
export const EXCEPTION_CHECK_TEXT: Record<ExceptionCheck, string> = {
  "expired": "Past its end date and still marked approved: close it, renew it through the process, or fix the data.",
  "awaiting-approval": "Requested and not yet decided. Until it is approved, the policy applies.",
  "approved-without-approver": "Marked approved with no approver named.",
  "self-approved": "Approved by the same role that asked for it.",
  "no-end-date": "No end date: an exception without an end becomes the policy.",
  "over-a-year": "Runs for more than a year: consider changing the policy instead.",
};
const DAY_MS = 86400000;
/** What a reviewer should look at on one exception. Closed and rejected ones need nothing. */
export function exceptionChecks(e: PolicyException, now = Date.now()): ExceptionCheck[] {
  if (e.status === "closed" || e.status === "rejected") return [];
  const out: ExceptionCheck[] = [];
  if (e.status === "requested") out.push("awaiting-approval");
  if (e.status === "approved" && e.expiresOn && Date.parse(e.expiresOn) < now - DAY_MS + 1) out.push("expired");
  if (e.status === "approved" && !e.approverRoleId) out.push("approved-without-approver");
  if (e.status === "approved" && e.approverRoleId && e.approverRoleId === e.requesterRoleId) out.push("self-approved");
  if (!e.expiresOn) out.push("no-end-date");
  else if (e.requestedOn && Date.parse(e.expiresOn) - Date.parse(e.requestedOn) > 366 * DAY_MS) out.push("over-a-year");
  return out;
}
export const openExceptionsPastExpiry = (m: ModelState, now = Date.now()) => policyExceptions(m).filter((e) => exceptionChecks(e, now).includes("expired"));

export function newReportAsset(): ReportAsset {
  return { id: newId("rp"), name: "New report", systemId: null, ownerRoleId: null, audience: "management", cdeIds: [], status: "not-certified", certifiedOn: "", recertifyDue: "" };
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
  for (const r of m.retentionRules ?? []) if (ref.systemId) r.systemIds = r.systemIds.filter((x) => x !== ref.systemId);
  for (const r of m.reports ?? []) {
    if (ref.systemId && r.systemId === ref.systemId) r.systemId = null;
    if (ref.cdeId) r.cdeIds = r.cdeIds.filter((x) => x !== ref.cdeId);
  }
}

export interface RegisterSummaryRow { register: string; entries: number; openGaps: number; headline: string }

/** One line per register for the steering report and the blueprint. */
export function registerSummary(m: ModelState, now = Date.now()): RegisterSummaryRow[] {
  const ws = [...registerWeaknesses(m, now), ...lifecycleWeaknesses(m, now)];
  const count = (cats: string[], pred: (t: string) => boolean = () => true) => ws.filter((w) => cats.includes(w.category) && pred(w.title)).length;
  const crit = criticalFlows(m);
  const agreed = crit.filter((f) => f.contract?.status === "agreed").length;
  const reports = reportAssets(m);
  const certified = reports.filter((r) => r.status === "certified" && !recertificationOverdue(r, now)).length;
  const pd = (m.systems ?? []).filter((s) => s.personalData);
  const listed = pd.length - personalDataSystemsWithoutRecord(m).length;
  return [
    { register: "Master data", entries: masterEntities(m).length, openGaps: count(["Master data"]), headline: `${masterEntities(m).filter((e) => owned(m, e.ownerRoleId) && e.matchRule.trim() && e.survivorship.trim()).length} of ${masterEntities(m).length} entities with a named owner, match and survivorship rules` },
    { register: "Reference code lists", entries: codeLists(m).length, openGaps: count(["Reference data"]), headline: `${codeLists(m).filter((c) => !codeListOverdue(c, now)).length} of ${codeLists(m).length} reviewed on time` },
    { register: "Processing records (GDPR Art. 30)", entries: processingActivities(m).length, openGaps: count(["Personal data"]), headline: `${listed} of ${pd.length} systems with personal data listed in a record` },
    { register: "Retention schedule", entries: retentionRules(m).length, openGaps: count(["Retention"]), headline: `${retentionRules(m).filter((r) => !disposalOverdue(r, now)).length} of ${retentionRules(m).length} rules with evidenced disposal or on hold` },
    { register: "Certified reports", entries: reports.length, openGaps: count(["Certified reports"]), headline: certifiedHeadline(certified, reports.length, reports.filter((r) => r.status === "certified" && failingCdesOf(m, r).length).length) },
    { register: "Traceability", entries: traceChains(m).length, openGaps: count(["Traceability"]), headline: traceChains(m).length ? `${traceChains(m).filter((t) => t.status === "ready").length} of ${traceChains(m).length} batch, lot or material elements traceable end to end without an unchecked manual step; ${recallDrillLine(m)}` : "No batch, lot or material element is marked critical" },
    { register: "Documents", entries: (m.documents ?? []).length, openGaps: documentWeaknesses(m, now).length, headline: `${(m.documents ?? []).filter((d) => d.status === "approved" && !documentReviewOverdue(d, now)).length} of ${(m.documents ?? []).filter((d) => d.status !== "retired").length} documents approved and within their review date` },
    { register: "Data contracts", entries: (m.flows ?? []).filter((f) => f.contract && f.contract.status !== "none").length, openGaps: count(["Data contracts"]), headline: `${agreed} of ${crit.length} flows carrying critical data under an agreed contract` },
  ];
}

function certifiedHeadline(certified: number, total: number, onRed: number): string {
  const base = `${certified} of ${total} reports with a valid certificate`;
  if (!onRed) return `${base}; none uses red data`;
  return `${base}; ${onRed} certified ${onRed === 1 ? "report uses" : "reports use"} red data`;
}
