/**
 * Spreadsheet (CSV) exports of the glossary, data elements and each register.
 * Excel-friendly: UTF-8 BOM, CRLF, and the same quoting and formula guard as the change log.
 * Glossary and data-element columns match the import templates, so a saved file can be imported again.
 */
import { csvCell } from "./audit";
import { parseTable } from "./sheet-import";
import { kpiCurrent } from "./metrics";
import type { Sheet } from "@/lib/xlsx-writer";
import { codeLists, formatAttributes, masterEntities, policyExceptions, processingActivities, reportAssets, retentionRules } from "./registers";
import { documents } from "./documents";
import { LAWFUL_BASES, NIS2_ANSWERS, NIS2_MEASURES, NIS2_STATUSES, PROCESSING_ROLES, SYSTEM_KINDS } from "../types";
import { formatSuppliers, measureAnswer, nis2Incidents } from "./nis2";
import type { DataFlow, ModelState } from "../types";

export const CSV_BOM = "\uFEFF";

export function toCsv(headers: string[], rows: (string | number)[][]): string {
  return CSV_BOM + [headers, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

const role = (m: ModelState, id: string | null | undefined) => (id && m.roles.find((r) => r.id === id)?.name) || "";
const sys = (m: ModelState, id: string | null | undefined) => (id && m.systems.find((s) => s.id === id)?.name) || "";
const names = (items: { id: string; name?: string; title?: string }[], ids: string[]) =>
  ids.map((id) => items.find((x) => x.id === id)?.name ?? items.find((x) => x.id === id)?.title ?? "").filter(Boolean).join("; ");
const yn = (v: boolean) => (v ? "yes" : "no");
const basis = (id: string) => LAWFUL_BASES.find((b) => b.id === id)?.label ?? id;

/** File name for a list export, e.g. halvard-group-glossary.csv */
export function csvFileName(m: ModelState, kind: string): string {
  const slug = (m.orgName || "governance-os").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "governance-os";
  return `${slug}-${kind}.csv`;
}

/** Same headers as TEMPLATES.terms / SAMPLES.terms. */
export function exportTermsCsv(m: ModelState): string {
  return toCsv(
    ["Name", "Definition", "Domain", "Owner", "Steward", "Status", "Synonyms", "Classification", "Review due", "Data elements"],
    m.terms.map((t) => [
      t.name, t.definition, t.domain, role(m, t.ownerRoleId), role(m, t.stewardRoleId), t.status,
      t.synonyms.join("; "), t.classification, t.reviewDue, names(m.cdes, t.cdeIds),
    ]),
  );
}

/** Same headers as TEMPLATES.cdes / SAMPLES.cdes. */
export function exportCdesCsv(m: ModelState): string {
  return toCsv(
    ["Name", "Domain", "Owner", "Steward", "Certified", "Reports"],
    m.cdes.map((c) => [c.name, c.domain, role(m, c.ownerRoleId), role(m, c.stewardRoleId), yn(c.certified), c.regulatoryReports.join("; ")]),
  );
}

export function exportSystemsCsv(m: ModelState): string {
  return toCsv(
    ["Name", "Layer", "Kind", "Technology", "Owner", "Classification", "Personal data", "Recovery tested", "NIS2", "Last restore test", ...NIS2_MEASURES.map((k) => k.label), "Suppliers"],
    m.systems.map((x) => [
      x.name, x.layer, SYSTEM_KINDS.find((k) => k.id === x.kind)?.label ?? "", x.tech, role(m, x.custodianRoleId), x.classification,
      yn(!!x.personalData), yn(x.recoveryTested), NIS2_STATUSES.find((k) => k.id === (x.nis2Status ?? "not-assessed"))?.label ?? "", x.lastRestoreTest ?? "",
      ...NIS2_MEASURES.map((k) => (x.nis2Status === "may-be-in-scope" ? NIS2_ANSWERS.find((a) => a.id === measureAnswer(x, k.field))!.label : "")),
      formatSuppliers(x.suppliers ?? []),
    ]),
  );
}

export function exportMasterCsv(m: ModelState): string {
  return toCsv(
    ["Name", "Domain", "Owner", "Steward", "System of record", "Hub", "Consumers", "Data elements", "Match rule", "Survivorship", "Records", "Duplicate %", "Tolerance %", "Key attributes", "Complete %", "Steward queue"],
    masterEntities(m).map((e) => [
      e.name, e.domain, role(m, e.ownerRoleId), role(m, e.stewardRoleId), sys(m, e.systemOfRecordId), sys(m, e.hubSystemId),
      names(m.systems, e.consumerSystemIds), names(m.cdes, e.cdeIds), e.matchRule, e.survivorship, e.records, e.duplicatePct, e.duplicateTolerancePct,
      formatAttributes(e, (id) => sys(m, id)), e.completePct ?? "", e.stewardQueue ?? "",
    ]),
  );
}

export function exportCodeListsCsv(m: ModelState): string {
  return toCsv(
    ["Name", "Standard", "Owner", "System", "Values", "Data elements", "Change process", "Last reviewed", "Review due"],
    codeLists(m).map((c) => [
      c.name, c.standard, role(m, c.ownerRoleId), sys(m, c.systemId), c.values, names(m.cdes, c.cdeIds), c.changeProcess, c.lastReviewed, c.reviewDue,
    ]),
  );
}

export function exportProcessingCsv(m: ModelState): string {
  return toCsv(
    ["Name", "Purpose", "Lawful basis", "Data subjects", "Data categories", "Recipients", "Transfers", "Retention", "Security", "Systems", "Owner", "DPIA",
      "Controller contact", "DPO contact", "Special categories", "Article 9 condition", "Transfer safeguard", "Role", "Controllers served", "Processing for controllers"],
    processingActivities(m).map((a) => [
      a.name, a.purpose, basis(a.lawfulBasis), a.dataSubjects, a.dataCategories, a.recipients, a.transfers, a.retention, a.security,
      names(m.systems, a.systemIds), role(m, a.ownerRoleId), a.dpia,
      a.controllerContact ?? "", a.dpoContact ?? "", a.specialCategories ?? "", a.art9Condition ?? "", a.transferSafeguard ?? "not-set",
      PROCESSING_ROLES.find((x) => x.id === (a.role ?? "controller"))?.label ?? "Controller", a.controllersServed ?? "", a.processingForControllers ?? "",
    ]),
  );
}

export function exportRetentionCsv(m: ModelState): string {
  return toCsv(
    ["Record class", "Basis", "Months", "Trigger", "Action", "Systems", "Processing records", "Owner", "Legal hold", "Last disposal"],
    retentionRules(m).map((r) => [
      r.recordClass, r.basis, r.months, r.trigger, r.action, names(m.systems, r.systemIds),
      names(processingActivities(m).map((a) => ({ id: a.id, name: a.name })), r.processingActivityIds),
      role(m, r.ownerRoleId), yn(r.legalHold), r.lastDisposal,
    ]),
  );
}

/** Measures with their owner, target and current value (live values as computed now). */
export function exportKpisCsv(m: ModelState, current: (k: ModelState["kpis"][number]) => number): string {
  return toCsv(
    ["Measure", "Formula", "Owner", "Current", "Target", "Direction", "Unit", "Live"],
    m.kpis.map((k) => [k.name, k.formula, role(m, k.ownerRoleId), current(k), k.target, k.direction, k.unit, yn(!!k.metric)]),
  );
}

/** Same headers as the policy exceptions import template. */
export function exportExceptionsCsv(m: ModelState): string {
  return toCsv(
    ["Exception", "Policy", "Requester", "Reason", "Requested on", "Expires on", "Residual risk", "Approver", "Status"],
    policyExceptions(m).map((e) => [e.title, e.policy, role(m, e.requesterRoleId), e.reason, e.requestedOn, e.expiresOn, e.residualRisk, role(m, e.approverRoleId), e.status]),
  );
}

/** Same headers as the NIS2 incidents import template; dates read "2026-12-01 06:40". */
export function exportIncidentsCsv(m: ModelState): string {
  const when = (v: string) => v.replace("T", " ");
  return toCsv(
    ["Incident", "Detected", "Systems", "Significant", "Early warning", "Notification", "Final report"],
    nis2Incidents(m).map((i) => [i.title, when(i.detectedOn), names(m.systems, i.systemIds), yn(i.significant), when(i.earlyWarningOn), when(i.notifiedOn), when(i.finalReportOn)]),
  );
}

export function exportReportsCsv(m: ModelState): string {
  return toCsv(
    ["Name", "System", "Owner", "Audience", "Data elements", "Status", "Certified on", "Recertify due"],
    reportAssets(m).map((r) => [
      r.name, sys(m, r.systemId), role(m, r.ownerRoleId), r.audience, names(m.cdes, r.cdeIds), r.status, r.certifiedOn, r.recertifyDue,
    ]),
  );
}

export function exportDocumentsCsv(m: ModelState): string {
  return toCsv(
    ["Title", "Kind", "Version", "Owner", "Approver", "Status", "Approved on", "Review due", "Location", "Summary"],
    documents(m).map((d) => [
      d.title, d.kind, d.version, role(m, d.ownerRoleId), role(m, d.approverRoleId), d.status, d.approvedOn, d.reviewDue, d.location, d.summary,
    ]),
  );
}

function flowRow(m: ModelState, f: DataFlow): (string | number)[] {
  const c = f.contract;
  return [
    sys(m, f.from), sys(m, f.to), f.mode, yn(f.controlled), names(m.cdes, f.cdeIds),
    c?.status ?? "none", role(m, c?.producerRoleId), role(m, c?.consumerRoleId), c?.schema ?? "",
    c?.freshnessHours ?? "", names(m.dqRules ?? [], c?.ruleIds ?? []), c?.version ?? "", c?.changeNotice ?? "",
  ];
}

export function exportContractsCsv(m: ModelState): string {
  return toCsv(
    ["From", "To", "Mode", "Controlled", "Data elements", "Contract status", "Producer", "Consumer", "Schema", "Freshness hours", "Rules", "Version", "Change notice"],
    (m.flows ?? []).map((f) => flowRow(m, f)),
  );
}

/** The lineage hops only, one row per flow; the same columns start the data contracts sheet. */
export function exportFlowsCsv(m: ModelState): string {
  return toCsv(["From", "To", "Mode", "Controlled", "Data elements"], (m.flows ?? []).map((f) => [sys(m, f.from), sys(m, f.to), f.mode, yn(f.controlled), names(m.cdes, f.cdeIds)]));
}

export const REGISTER_CSV = {
  master: { kind: "master-data", build: exportMasterCsv },
  systems: { kind: "systems", build: exportSystemsCsv },
  flows: { kind: "lineage-hops", build: exportFlowsCsv },
  reference: { kind: "code-lists", build: exportCodeListsCsv },
  processing: { kind: "processing-records", build: exportProcessingCsv },
  retention: { kind: "retention", build: exportRetentionCsv },
  exceptions: { kind: "policy-exceptions", build: exportExceptionsCsv },
  incidents: { kind: "nis2-incidents", build: exportIncidentsCsv },
  reports: { kind: "reports", build: exportReportsCsv },
  documents: { kind: "documents", build: exportDocumentsCsv },
  contracts: { kind: "data-flows", build: exportContractsCsv },
};

/** CSV text back to cells for the workbook: numbers stay numbers, the formula guard is not needed in an Excel cell. */
function csvRows(csv: string): (string | number)[][] {
  return parseTable(csv).map((r, i) => r.map((v) => {
    const t = v.replace(/^'(?=[=+\-@\t\r])/, "");
    return i > 0 && /^-?\d+(\.\d+)?$/.test(t) && t.length < 15 && !/^0\d/.test(t) ? Number(t) : t;
  }));
}

/** Every list and register in one workbook, a sheet each, with the same columns as the single CSV exports (so each sheet can be saved as CSV and imported again). */
export function allRegistersSheets(m: ModelState): Sheet[] {
  const parts: [string, string][] = [
    ["Measures", exportKpisCsv(m, (k) => kpiCurrent(m, k))], ["Glossary", exportTermsCsv(m)], ["Data elements", exportCdesCsv(m)], ["Systems", exportSystemsCsv(m)], ["Lineage hops", exportFlowsCsv(m)],
    ["Data contracts", exportContractsCsv(m)], ["Master data", exportMasterCsv(m)], ["Code lists", exportCodeListsCsv(m)], ["Processing records", exportProcessingCsv(m)],
    ["Retention", exportRetentionCsv(m)], ["Policy exceptions", exportExceptionsCsv(m)], ["NIS2 incidents", exportIncidentsCsv(m)], ["Certified reports", exportReportsCsv(m)], ["Documents", exportDocumentsCsv(m)],
  ];
  const sheets = parts.map(([name, csv]) => ({ name, rows: csvRows(csv) }));
  const contents: Sheet = { name: "Contents", rows: [["Sheet", "Rows"], ...sheets.map((s) => [s.name, Math.max(0, s.rows.length - 1)] as (string | number)[]), [], [`${m.orgName || "Governance OS"} · exported ${new Date().toISOString().slice(0, 10)}`, ""]] };
  return [contents, ...sheets];
}

export function xlsxFileName(m: ModelState): string {
  return csvFileName(m, "registers").replace(/\.csv$/, ".xlsx");
}
