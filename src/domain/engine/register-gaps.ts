import type { CodeList, DataContract, DocumentRecord, MasterEntity, ModelState, PolicyException, ProcessingActivity, ReportAsset, RetentionRule } from "../types";
import {
  attributeSummary, codeListOverdue, codeLists, art9Missing, contractGaps, criticalFlows, disposalOverdue, duplicatesOverTolerance, exceptionChecks, failingCdesOf, hasTransfer, HIGH_STAKES,
  masterEntities, owned, personalDataSystemsWithoutRecord, policyExceptions, processingActivities, recertificationOverdue, reportAssets, retentionRules,
} from "./registers";
import { documentReviewOverdue, documents } from "./documents";
import { recallDrillLine, traceabilityWeaknesses, traceChains } from "./traceability";
import { incidentGaps, incidentOverdue, nis2Incidents, nis2InScope, nis2Overview } from "./nis2";

/*
 * One set of checks per register entry. The tab counts on Registers, the "Open gaps" column of the
 * steering report (section 6) and the blueprint (section 16) all count entries with at least one gap
 * from these functions, so they cannot disagree. Every entry Review raises a finding on has a gap here too.
 */

type Gap = string | false;
const keep = (xs: Gap[]): string[] => xs.filter((x): x is string => Boolean(x));
const hasSystem = (m: ModelState, id: string | null | undefined) => !!id && (m.systems ?? []).some((s) => s.id === id);

/** What a master data entity still lacks, in plain words. */
export function masterGaps(m: ModelState, e: MasterEntity): string[] {
  const attr = attributeSummary(e);
  return keep([!owned(m, e.ownerRoleId) && "owner", !hasSystem(m, e.systemOfRecordId) && "system of record", !e.matchRule.trim() && "match rule", !e.survivorship.trim() && "survivorship rule",
    duplicatesOverTolerance(e) && "duplicates above tolerance", !attr.total && "key attributes",
    attr.settled < attr.total && `winning system for ${attr.total - attr.settled} attribute${attr.total - attr.settled === 1 ? "" : "s"}`]);
}

export const codeListGaps = (m: ModelState, c: CodeList, now = Date.now()): string[] =>
  keep([!owned(m, c.ownerRoleId) && "owner", !c.changeProcess.trim() && "change process", codeListOverdue(c, now) && "review"]);

/** What an Article 30 record still lacks, in plain words (the same checks Review runs). */
export function recordGaps(a: ProcessingActivity): string[] {
  const common = [hasTransfer(a) && (a.transferSafeguard ?? "not-set") === "not-set" && "transfer safeguard", a.dpia === "needed" && "the DPIA it needs", !a.systemIds.length && "the systems it runs on"];
  // A processor keeps the shorter Art. 30(2) record: who it works for, what it does for each, transfers and security.
  if (a.role === "processor") return keep([
    !a.controllerContact?.trim() && "our name and contact", !a.controllersServed?.trim() && "controllers we act for",
    !a.processingForControllers?.trim() && "processing done for each controller", !a.security.trim() && "security measures", ...common,
  ]);
  return keep([
    !a.purpose.trim() && "purpose", a.lawfulBasis === "not-set" && "lawful basis", !a.dataSubjects.trim() && "people concerned", !a.dataCategories.trim() && "personal data",
    !a.recipients.trim() && "who receives it", !a.retention.trim() && "how long it is kept", !a.security.trim() && "security measures", !a.controllerContact?.trim() && "controller contact",
    art9Missing(a) && "Article 9 condition", ...common,
  ]);
}

export const retentionGaps = (m: ModelState, r: RetentionRule, now = Date.now()): string[] =>
  keep([!owned(m, r.ownerRoleId) && "owner", !r.basis.trim() && "why this period", !r.trigger.trim() && "what starts the clock", !r.systemIds.length && "the systems it applies to",
    disposalOverdue(r, now) && (r.action === "archive" ? "archive run evidence" : "disposal evidence")]);

export const reportGaps = (m: ModelState, r: ReportAsset, now = Date.now()): string[] =>
  keep([!owned(m, r.ownerRoleId) && "owner", !r.cdeIds.length && "critical data it uses", HIGH_STAKES.includes(r.audience) && r.status !== "certified" && "certification",
    recertificationOverdue(r, now) && "recertification", r.status === "certified" && failingCdesOf(m, r).length > 0 && "data back above its quality minimum"]);

const BINDING: DocumentRecord["kind"][] = ["policy", "standard"];
export function documentGaps(m: ModelState, d: DocumentRecord, now = Date.now()): string[] {
  if (d.status === "retired") return [];
  const selfApproved = !!d.ownerRoleId && d.ownerRoleId === d.approverRoleId;
  return keep([!owned(m, d.ownerRoleId) && "owner", (!d.approverRoleId || selfApproved) && "a different approver", BINDING.includes(d.kind) && d.status !== "approved" && "approval",
    !d.location.trim() && "where it lives", documentReviewOverdue(d, now) && "review", d.status === "approved" && !d.reviewDue && "next review date"]);
}

/** Gaps on one data flow's contract: an agreed contract's missing parts, or no agreed contract (none or still a draft) on a critical flow. */
export function flowContractGaps(c: DataContract | undefined, critical: boolean): string[] {
  if (c?.status === "agreed") return contractGaps(c);
  if (!critical) return [];
  return [c && c.status === "draft" ? "agreement on the draft contract for this critical flow" : "a contract for this critical flow"];
}

/** What a policy exception still lacks or needs decided. Closed and rejected ones need nothing. */
export function exceptionGaps(e: PolicyException, now = Date.now()): string[] {
  if (e.status === "closed" || e.status === "rejected") return [];
  const checks = exceptionChecks(e, now);
  return keep([!e.policy.trim() && "the policy", !e.reason.trim() && "a reason", !e.requesterRoleId && "a requester", !e.expiresOn && "an end date",
    e.status === "approved" && !e.approverRoleId && "an approver", checks.includes("awaiting-approval") && "a decision on the request",
    checks.includes("expired") && "renewal or closure: it is past its end date", checks.includes("self-approved") && "an approver other than the requester",
    checks.includes("over-a-year") && "a shorter term, or a change to the policy"]);
}

export type RegisterId = "master" | "reference" | "contracts" | "processing" | "retention" | "exceptions" | "documents" | "reports" | "incidents";

/** Systems with personal data that no retention rule covers (only once a schedule exists). */
export function personalDataSystemsWithoutRetention(m: ModelState) {
  if (!retentionRules(m).length) return [];
  const covered = new Set(retentionRules(m).flatMap((r) => r.systemIds));
  return (m.systems ?? []).filter((s) => s.personalData && !covered.has(s.id));
}

/** How many items in each register still have something to complete: entries with a gap, plus systems with personal data no record or retention rule covers. */
export function registerGapCounts(m: ModelState, now = Date.now()): Record<RegisterId, number> {
  const crit = new Set(criticalFlows(m).map((f) => f.id));
  const n = <T,>(xs: T[], f: (x: T) => string[]) => xs.filter((x) => f(x).length > 0).length;
  return {
    master: n(masterEntities(m), (e) => masterGaps(m, e)),
    reference: n(codeLists(m), (c) => codeListGaps(m, c, now)),
    contracts: (m.flows ?? []).filter((f) => flowContractGaps(f.contract, crit.has(f.id)).length > 0).length,
    processing: n(processingActivities(m), recordGaps) + personalDataSystemsWithoutRecord(m).length,
    retention: n(retentionRules(m), (r) => retentionGaps(m, r, now)) + personalDataSystemsWithoutRetention(m).length,
    exceptions: n(policyExceptions(m), (e) => exceptionGaps(e, now)),
    documents: n(documents(m), (d) => documentGaps(m, d, now)),
    reports: n(reportAssets(m), (r) => reportGaps(m, r, now)),
    incidents: n(nis2Incidents(m), (i) => incidentGaps(i, now)),
  };
}

export interface RegisterSummaryRow { register: string; entries: number; openGaps: number; headline: string }

/** One line per register for the steering report and the blueprint. Open gaps = registerGapCounts. */
export function registerSummary(m: ModelState, now = Date.now()): RegisterSummaryRow[] {
  const g = registerGapCounts(m, now);
  const crit = criticalFlows(m);
  const agreed = crit.filter((f) => f.contract?.status === "agreed").length;
  const reports = reportAssets(m);
  const certified = reports.filter((r) => r.status === "certified" && !recertificationOverdue(r, now)).length;
  const pd = (m.systems ?? []).filter((s) => s.personalData);
  const listed = pd.length - personalDataSystemsWithoutRecord(m).length;
  const ex = policyExceptions(m);
  const live = ex.filter((e) => e.status === "approved" || e.status === "requested");
  const expired = ex.filter((e) => exceptionChecks(e, now).includes("expired")).length;
  const waiting = ex.filter((e) => e.status === "requested").length;
  const docs = documents(m).filter((d) => d.status !== "retired");
  const nis2 = nis2Overview(m, now);
  const incidents = nis2Incidents(m);
  const significant = incidents.filter((i) => i.significant);
  const late = significant.filter((i) => incidentOverdue(i, now).length > 0).length;
  return [
    { register: "Master data", entries: masterEntities(m).length, openGaps: g.master, headline: `${masterEntities(m).filter((e) => owned(m, e.ownerRoleId) && e.matchRule.trim() && e.survivorship.trim()).length} of ${masterEntities(m).length} entities with a named owner, match and survivorship rules` },
    { register: "Reference code lists", entries: codeLists(m).length, openGaps: g.reference, headline: `${codeLists(m).filter((c) => !codeListOverdue(c, now)).length} of ${codeLists(m).length} reviewed on time` },
    { register: "Processing records (GDPR Art. 30)", entries: processingActivities(m).length, openGaps: g.processing, headline: `${listed} of ${pd.length} systems with personal data listed in a record` },
    { register: "Retention schedule", entries: retentionRules(m).length, openGaps: g.retention, headline: `${retentionRules(m).filter((r) => !disposalOverdue(r, now)).length} of ${retentionRules(m).length} rules with evidenced disposal or on hold` },
    { register: "Certified reports", entries: reports.length, openGaps: g.reports, headline: certifiedHeadline(certified, reports.length, reports.filter((r) => r.status === "certified" && failingCdesOf(m, r).length).length) },
    { register: "Traceability", entries: traceChains(m).length, openGaps: traceabilityWeaknesses(m).length, headline: traceChains(m).length ? `${traceChains(m).filter((t) => t.status === "ready").length} of ${traceChains(m).length} batch, lot or material elements traceable end to end without an unchecked manual step; ${recallDrillLine(m)}` : "No batch, lot or material element is marked critical" },
    { register: "Documents", entries: documents(m).length, openGaps: g.documents, headline: `${docs.filter((d) => d.status === "approved" && !documentReviewOverdue(d, now)).length} of ${docs.length} documents approved and within their review date` },
    { register: "Data contracts", entries: (m.flows ?? []).filter((f) => crit.some((c) => c.id === f.id) || (f.contract && f.contract.status !== "none")).length, openGaps: g.contracts, headline: `${agreed} of ${crit.length} flows carrying critical data under an agreed contract` },
    { register: "Policy exceptions", entries: ex.length, openGaps: g.exceptions, headline: ex.length ? `${live.length} open; ${expired} past ${expired === 1 ? "its" : "their"} end date, ${waiting} awaiting a decision` : "No exceptions recorded" },
    { register: "NIS2 incidents", entries: incidents.length, openGaps: g.incidents, headline: incidents.length ? `${significant.length} significant, ${late ? `${late} past a reporting deadline` : "none past a reporting deadline"}; ${incidents.length - significant.length} minor` : "No incidents recorded" },
    { register: "NIS2 systems and suppliers", entries: nis2InScope(m).length, openGaps: nis2.systemsWithGaps, headline: nis2.inScope ? `${nis2.inScope - nis2.systemsWithGaps} of ${nis2.inScope} systems in scope with owner, tested recovery, Article 21 measures and reviewed suppliers; ${nis2.suppliersToReview} supplier${nis2.suppliersToReview === 1 ? "" : "s"} to review` : "No system is marked as possibly in NIS2 scope" },
  ];
}

function certifiedHeadline(certified: number, total: number, onRed: number): string {
  const base = `${certified} of ${total} reports with a valid certificate`;
  if (!onRed) return `${base}; none uses red data`;
  return `${base}; ${onRed} certified ${onRed === 1 ? "report uses" : "reports use"} red data`;
}
