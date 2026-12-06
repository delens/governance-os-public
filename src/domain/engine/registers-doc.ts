import type { ModelState } from "../types";
import { roleLabel } from "./helpers";
import { flowLineage } from "./lineage";
import { documentReviewOverdue } from "./documents";
import {
  codeListOverdue, codeLists, contractGaps, criticalFlows, disposalOverdue, failingCdesOf, masterEntities, policyExceptions, processingActivities, recertificationOverdue, reportAssets, retentionRules,
} from "./registers";
import { exceptionGaps, registerSummary } from "./register-gaps";

const table = (head: string[], rows: (string | number)[][]) =>
  rows.length ? [`| ${head.join(" | ")} |`, `| ${head.map(() => "---").join(" | ")} |`, ...rows.map((r) => `| ${r.map((c) => String(c).replace(/\|/g, "/")).join(" | ")} |`)].join("\n") : "_None recorded yet._";

/** Blueprint section: every register in one place, as tables a data office can hand over. */
export function registersMd(m: ModelState, now = Date.now()): string {
  const sys = (id: string | null | undefined) => (m.systems ?? []).find((s) => s.id === id)?.name ?? "not set";
  const cde = (id: string) => m.cdes.find((c) => c.id === id)?.name ?? id;
  const lineageRows = m.cdes.filter((c) => c.regulatoryReports.length).map((c) => {
    const l = flowLineage(m, c.id);
    return [c.name, `${c.lineageCoverage}%`, l ? `${l.hops} hops, ${l.controlled} reconciled, ${l.endToEnd ? "source to report traced" : "chain incomplete"}` : "estimate (no documented flow)"];
  });
  return [
    table(["Register", "Entries", "State", "Open gaps"], registerSummary(m, now).map((r) => [r.register, r.entries, r.headline, r.openGaps])),
    "### Master data",
    table(["Entity", "System of record", "Owner", "Match rule", "Survivorship", "Duplicates (tolerance)"], masterEntities(m).map((e) => [e.name, sys(e.systemOfRecordId), roleLabel(m, e.ownerRoleId), e.matchRule || "missing", e.survivorship || "missing", `${e.duplicatePct}% (${e.duplicateTolerancePct}%)`])),
    "### Reference code lists",
    table(["Code list", "Standard", "Owner", "Maintained in", "Next review"], codeLists(m).map((c) => [c.name, c.standard, roleLabel(m, c.ownerRoleId), sys(c.systemId), `${c.reviewDue.slice(0, 10)}${codeListOverdue(c, now) ? " (overdue)" : ""}`])),
    "### Records of processing (GDPR Art. 30)",
    table(["Activity", "Purpose", "Lawful basis", "Kept for", "Systems", "DPIA"], processingActivities(m).map((a) => [a.name, a.purpose || "missing", a.lawfulBasis, a.retention || "missing", a.systemIds.map(sys).join(", "), a.dpia])),
    "### Retention schedule",
    table(["Records", "Kept for", "Clock starts", "Then", "Owner", "Last disposal"], retentionRules(m).map((r) => [r.recordClass, `${r.months} months`, r.trigger || "not set", r.action, roleLabel(m, r.ownerRoleId), r.legalHold ? "legal hold" : r.lastDisposal ? `${r.lastDisposal.slice(0, 10)}${disposalOverdue(r, now) ? " (overdue)" : ""}` : "never"])),
    "### Certified reports",
    table(["Report", "Audience", "Owner", "Certification", "Red data"], reportAssets(m).map((r) => [r.name, r.audience, roleLabel(m, r.ownerRoleId), r.status === "certified" ? `certified ${r.certifiedOn.slice(0, 10)}, due ${r.recertifyDue.slice(0, 10)}${recertificationOverdue(r, now) ? " (expired)" : ""}` : r.status, failingCdesOf(m, r).map(cde).join(", ") || "none"])),
    "### Documents and records",
    table(["Document", "Type", "Version", "Owner", "Approver", "Status", "Next review"], (m.documents ?? []).map((d) => [d.title, d.kind, d.version, roleLabel(m, d.ownerRoleId), roleLabel(m, d.approverRoleId), d.status === "approved" ? `approved ${d.approvedOn.slice(0, 10)}` : d.status, d.reviewDue ? `${d.reviewDue.slice(0, 10)}${documentReviewOverdue(d, now) ? " (overdue)" : ""}` : "not set"])),
    "### Data contracts",
    table(["Flow", "Contract", "Producer", "Consumer", "Fresh within", "Gaps"], criticalFlows(m).map((f) => [`${sys(f.from)} → ${sys(f.to)}`, f.contract?.status ?? "none", roleLabel(m, f.contract?.producerRoleId ?? null), roleLabel(m, f.contract?.consumerRoleId ?? null), f.contract?.freshnessHours != null ? `${f.contract.freshnessHours} h` : "—", contractGaps(f.contract).join(", ") || "—"])),
    "### Policy exceptions",
    table(["Exception", "Policy", "Requested by", "Approved by", "Status", "Ends", "Still to do"], policyExceptions(m).map((e) => [e.title, e.policy || "not set", roleLabel(m, e.requesterRoleId), roleLabel(m, e.approverRoleId), e.status, e.expiresOn ? e.expiresOn.slice(0, 10) : "no end date", exceptionGaps(e, now).join(", ") || "nothing"])),
    "### Lineage of critical data, from the documented flows",
    "Coverage: 60 points when the hops carrying a CDE reach from a source system to a report (30 when the chain is broken), plus up to 40 points for the share of those hops with a reconciliation control. A CDE no documented flow carries keeps its estimate.",
    table(["CDE", "Coverage", "How it is worked out"], lineageRows),
  ].join("\n\n");
}
