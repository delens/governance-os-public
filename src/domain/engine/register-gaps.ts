import type { CodeList, DataContract, DocumentRecord, MasterEntity, ModelState, PolicyException, ProcessingActivity, ReportAsset, RetentionRule } from "../types";
import {
  attributeSummary, codeListOverdue, codeLists, art9Missing, contractGaps, criticalFlows, disposalOverdue, duplicatesOverTolerance, hasTransfer, HIGH_STAKES,
  masterEntities, policyExceptions, processingActivities, reportAssets, retentionRules,
} from "./registers";
import { documentReviewOverdue, documents } from "./documents";

type Gap = string | false;
const keep = (xs: Gap[]): string[] => xs.filter((x): x is string => Boolean(x));

/** What a master data entity still lacks, in plain words. */
export function masterGaps(e: MasterEntity): string[] {
  const attr = attributeSummary(e);
  return keep([!e.ownerRoleId && "owner", !e.systemOfRecordId && "system of record", !e.matchRule.trim() && "match rule", !e.survivorship.trim() && "survivorship rule",
    duplicatesOverTolerance(e) && "duplicates above tolerance", !attr.total && "key attributes",
    attr.settled < attr.total && `winning system for ${attr.total - attr.settled} attribute${attr.total - attr.settled === 1 ? "" : "s"}`]);
}

export const codeListGaps = (c: CodeList): string[] => keep([!c.ownerRoleId && "owner", !c.changeProcess.trim() && "change process", codeListOverdue(c) && "review"]);

/** What an Article 30 record still lacks, in plain words (the same checks Review runs). */
export function recordGaps(a: ProcessingActivity): string[] {
  // A processor keeps the shorter Art. 30(2) record: who it works for, what it does for each, transfers and security.
  if (a.role === "processor") return keep([
    !a.controllerContact?.trim() && "our name and contact", !a.controllersServed?.trim() && "controllers we act for",
    !a.processingForControllers?.trim() && "processing done for each controller", !a.security.trim() && "security measures",
    hasTransfer(a) && (a.transferSafeguard ?? "not-set") === "not-set" && "transfer safeguard",
  ]);
  return keep([
    !a.purpose.trim() && "purpose", a.lawfulBasis === "not-set" && "lawful basis", !a.dataSubjects.trim() && "people concerned", !a.dataCategories.trim() && "personal data",
    !a.retention.trim() && "how long it is kept", !a.security.trim() && "security measures", !a.controllerContact?.trim() && "controller contact",
    art9Missing(a) && "Article 9 condition", hasTransfer(a) && (a.transferSafeguard ?? "not-set") === "not-set" && "transfer safeguard",
  ]);
}

export const retentionGaps = (r: RetentionRule): string[] =>
  keep([!r.ownerRoleId && "owner", !r.basis.trim() && "why this period", !r.trigger.trim() && "what starts the clock", disposalOverdue(r) && !r.legalHold && "disposal evidence"]);

export const reportGaps = (r: ReportAsset): string[] =>
  keep([!r.ownerRoleId && "owner", !r.cdeIds.length && "critical data it uses", HIGH_STAKES.includes(r.audience) && r.status !== "certified" && "certification"]);

export function documentGaps(d: DocumentRecord): string[] {
  const selfApproved = !!d.ownerRoleId && d.ownerRoleId === d.approverRoleId;
  return keep([!d.ownerRoleId && "owner", (!d.approverRoleId || selfApproved) && "a different approver", !d.location.trim() && "where it lives", documentReviewOverdue(d) && "review"]);
}

/** Gaps on one data flow's contract: an agreed contract's missing parts, or a missing contract on a critical flow. */
export function flowContractGaps(c: DataContract | undefined, critical: boolean): string[] {
  if (c?.status === "agreed") return contractGaps(c);
  return critical && !(c && c.status !== "none") ? ["a contract for this critical flow"] : [];
}

/** What a policy exception still lacks before anyone can review it. */
export const exceptionGaps = (e: PolicyException): string[] =>
  [!e.policy.trim() && "the policy", !e.reason.trim() && "a reason", !e.requesterRoleId && "a requester", !e.expiresOn && "an end date", e.status === "approved" && !e.approverRoleId && "an approver"].filter((x): x is string => !!x);

export type RegisterId = "master" | "reference" | "contracts" | "processing" | "retention" | "exceptions" | "documents" | "reports";

/** How many entries in each register still have something to complete. */
export function registerGapCounts(m: ModelState): Record<RegisterId, number> {
  const crit = new Set(criticalFlows(m).map((f) => f.id));
  const n = <T,>(xs: T[], f: (x: T) => string[]) => xs.filter((x) => f(x).length > 0).length;
  return {
    master: n(masterEntities(m), masterGaps),
    reference: n(codeLists(m), codeListGaps),
    contracts: (m.flows ?? []).filter((f) => flowContractGaps(f.contract, crit.has(f.id)).length > 0).length,
    processing: n(processingActivities(m), recordGaps),
    retention: n(retentionRules(m), retentionGaps),
    exceptions: n(policyExceptions(m), exceptionGaps),
    documents: n(documents(m), documentGaps),
    reports: n(reportAssets(m), reportGaps),
  };
}
