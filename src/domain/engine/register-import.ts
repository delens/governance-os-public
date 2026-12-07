/**
 * Import register lists (master data, code lists, reports, documents) from a spreadsheet or CSV.
 * The columns are the ones the register exports write, so an exported file can be added to another model.
 * Pure: parse, preview, then apply. Rows whose name already exists are skipped; unknown owners, systems
 * and data elements become notes, never new records.
 */
import { CLASSIFICATIONS, DOMAINS, LAWFUL_BASES, NIS2_ANSWERS, NIS2_MEASURES, NIS2_STATUSES, PROCESSING_ROLES, SYSTEM_KINDS, SYSTEM_LAYERS, TRANSFER_SAFEGUARDS } from "../types";
import type { Nis2Answer, Nis2Incident, Role, CodeList, DataFlow, DataSystem, DataContract, DocumentRecord, Domain, LawfulBasis, MasterEntity, ModelState, PolicyException, ProcessingActivity, ReportAsset, RetentionRule } from "../types";
import { DOCUMENT_KINDS, DOCUMENT_STATUSES } from "../types";
import { documents, newDocument } from "./documents";
import { newNis2Incident, nis2Incidents, parseSuppliers } from "./nis2";
import { codeLists, emptyContract, masterEntities, newCodeList, newMasterEntity, newPolicyException, newProcessingActivity, newReportAsset, newRetentionRule, parseAttributes, policyExceptions, processingActivities, reportAssets, retentionRules } from "./registers";
import { matchRole, parseTable, toDomain } from "./sheet-import";
import { newId } from "./ids";
import { newSystem } from "./estate";
import { changedKeys, describeValue, sameValue, type FieldChange, type UpdatePlan, EXISTING_REASON } from "./update-plan";

export type RegisterKind = "master" | "reference" | "reports" | "documents" | "processing" | "retention" | "exceptions" | "incidents" | "systems" | "flows" | "contracts";
type Rec = { id: string };
type Ctx = { m: ModelState; warn: (msg: string) => void; missingRole?: (name: string, assign: (r: Rec, id: string) => void) => void };

const norm = (s: string) => s.toLowerCase().replace(/[_\-*]+/g, " ").replace(/\s+/g, " ").trim();
const list = (v: string) => v.split(/[;|]/).map((s) => s.trim()).filter(Boolean);
const isoDate = (v: string): string | null => {
  const t = v.trim();
  if (!t) return "";
  const iso = /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : (/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(t)?.slice(1).reverse().map((x) => x.padStart(2, "0")).join("-") ?? "");
  return iso && !Number.isNaN(Date.parse(iso)) ? iso : null;
};
const num = (v: string): number | null => { const n = Number(v.replace(",", ".").trim()); return v.trim() !== "" && Number.isFinite(n) && n >= 0 ? n : null; };

interface Col<T> { headers: string[]; label: string; set: (r: T, v: string, c: Ctx) => void }
interface Spec<T extends Rec> {
  label: string;
  tab: string;
  nameHeaders: string[];
  existing: (m: ModelState) => string[];
  make: () => T;
  setName: (r: T, v: string) => void;
  cols: Col<T>[];
  /** Header line and one example row for the downloadable template. */
  template: string;
}

const roleCol = <T,>(headers: string[], label: string, field: (r: T, id: string | null) => void): Col<T> => ({
  headers, label,
  set: (r, v, c) => {
    if (!v.trim()) return;
    const id = matchRole(c.m, v);
    if (!id) {
      c.warn(`${label} "${v}" matches no role, so it is left empty.`);
      c.missingRole?.(v.trim(), (rec, rid) => field(rec as T, rid));
    }
    field(r, id);
  },
});
const sysId = (m: ModelState, v: string) => m.systems.find((s) => norm(s.name) === norm(v))?.id ?? null;
const systemCol = <T,>(headers: string[], label: string, field: (r: T, id: string | null) => void): Col<T> => ({
  headers, label,
  set: (r, v, c) => {
    if (!v.trim()) return;
    const id = sysId(c.m, v);
    if (!id) c.warn(`System "${v}" is not in the model, so it is left empty.`);
    field(r, id);
  },
});
const systemsCol = <T,>(headers: string[], label: string, field: (r: T, ids: string[]) => void): Col<T> => ({
  headers, label,
  set: (r, v, c) => {
    const ids: string[] = [];
    for (const n of list(v)) { const id = sysId(c.m, n); if (!id) c.warn(`System "${n}" is not in the model, so it is not linked.`); else if (!ids.includes(id)) ids.push(id); }
    field(r, ids);
  },
});
const cdesCol = <T,>(field: (r: T, ids: string[]) => void): Col<T> => ({
  headers: ["data elements", "critical data elements", "cdes"], label: "Data elements",
  set: (r, v, c) => {
    const ids: string[] = [];
    for (const n of list(v)) { const x = c.m.cdes.find((e) => norm(e.name) === norm(n)); if (!x) c.warn(`Data element "${n}" is not in the model, so it is not linked.`); else if (!ids.includes(x.id)) ids.push(x.id); }
    field(r, ids);
  },
});
const textCol = <T,>(headers: string[], label: string, field: (r: T, v: string) => void): Col<T> => ({ headers, label, set: (r, v) => field(r, v.trim()) });
const dateCol = <T,>(headers: string[], label: string, field: (r: T, v: string) => void): Col<T> => ({
  headers, label,
  set: (r, v, c) => { const d = isoDate(v); if (d === null) c.warn(`${label} "${v}" is not a date (use YYYY-MM-DD or DD.MM.YYYY), so it is left as it was.`); else if (v.trim()) field(r, d); },
});
/** "2026-12-01 06:40", "2026-12-01T06:40", "01.12.2026 06:40" or a plain date, stored as YYYY-MM-DDTHH:mm (or YYYY-MM-DD). Null when it is not a date. */
export function normWhen(v: string): string | null {
  const t = v.trim();
  if (!t) return "";
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{1,2}):(\d{2}))?/.exec(t);
  const eu = /^(\d{1,2})[./](\d{1,2})[./](\d{4})(?:[ T](\d{1,2}):(\d{2}))?/.exec(t);
  const [y, mo, d, hh, mm] = iso ? [iso[1]!, iso[2]!, iso[3]!, iso[4], iso[5]] : eu ? [eu[3]!, eu[2]!.padStart(2, "0"), eu[1]!.padStart(2, "0"), eu[4], eu[5]] : [];
  if (!y || Number.isNaN(Date.parse(`${y}-${mo}-${d}`))) return null;
  return hh === undefined || mm === undefined ? `${y}-${mo}-${d}` : `${y}-${mo}-${d}T${hh.padStart(2, "0")}:${mm}`;
}
const whenCol = <T,>(headers: string[], label: string, field: (r: T, v: string) => void): Col<T> => ({
  headers, label,
  set: (r, v, c) => { const d = normWhen(v); if (d === null) c.warn(`${label} "${v}" is not a date and time (use YYYY-MM-DD HH:MM), so it is left as it was.`); else if (v.trim()) field(r, d); },
});
const numCol = <T,>(headers: string[], label: string, field: (r: T, v: number) => void): Col<T> => ({
  headers, label,
  set: (r, v, c) => { if (!v.trim()) return; const n = num(v); if (n === null) c.warn(`${label} "${v}" is not a number, so it is left as it was.`); else field(r, n); },
});
function enumCol<T, V extends string>(headers: string[], label: string, options: readonly V[], field: (r: T, v: V) => void): Col<T> {
  return {
    headers, label,
    set: (r, v, c) => {
      if (!v.trim()) return;
      const hit = options.find((o) => norm(o) === norm(v));
      if (!hit) c.warn(`${label} "${v}" is not one of ${options.join(", ")}, so it is left as it was.`); else field(r, hit);
    },
  };
}
const yesNo = (v: string): boolean | null => (/^(yes|y|true|1|x)$/i.test(v.trim()) ? true : /^(no|n|false|0)$/i.test(v.trim()) ? false : null);
const yesNoCol = <T,>(headers: string[], label: string, field: (r: T, v: boolean) => void): Col<T> => ({
  headers, label,
  set: (r, v, c) => {
    if (!v.trim()) return;
    if (/^(yes|y|true|1|x)$/i.test(v.trim())) field(r, true);
    else if (/^(no|n|false|0)$/i.test(v.trim())) field(r, false);
    else c.warn(`${label} "${v}" is not yes or no, so it is left as it was.`);
  },
});
const domainCol = <T,>(field: (r: T, d: Domain) => void): Col<T> => ({
  headers: ["domain", "business domain", "area"], label: "Domain",
  set: (r, v, c) => { if (!v.trim()) return; const d = toDomain(v); if (!d) c.warn(`Domain "${v}" is not one of ${DOMAINS.join(", ")}, so it is left as it was.`); else field(r, d); },
});

/** A column whose cell is one of a list of labels (case-insensitive), stored as the matching id. */
const labelCol = <T, V extends string>(headers: string[], label: string, options: readonly { id: V; label: string }[], field: (r: T, v: V) => void): Col<T> => ({
  headers, label,
  set: (r, v, c) => {
    if (!v.trim()) return;
    const hit = options.find((o) => norm(o.label) === norm(v) || norm(o.id) === norm(v));
    if (!hit) c.warn(`${label} "${v}" is not one of ${options.map((o) => o.label).join(", ")}, so it is left as it was.`); else field(r, hit.id);
  },
});

const SPECS: { master: Spec<MasterEntity>; reference: Spec<CodeList>; reports: Spec<ReportAsset>; documents: Spec<DocumentRecord>; processing: Spec<ProcessingActivity>; retention: Spec<RetentionRule>; exceptions: Spec<PolicyException>; incidents: Spec<Nis2Incident>; systems: Spec<DataSystem> } = {
  master: {
    label: "Master data", tab: "master", nameHeaders: ["name", "master entity", "entity"],
    existing: (m) => masterEntities(m).map((x) => x.name), make: newMasterEntity, setName: (r, v) => { r.name = v; },
    cols: [
      domainCol((r, d) => { r.domain = d; }),
      roleCol(["owner", "data owner"], "Owner", (r, id) => { r.ownerRoleId = id; }),
      roleCol(["steward", "data steward"], "Steward", (r, id) => { r.stewardRoleId = id; }),
      systemCol(["system of record", "source of truth"], "System of record", (r, id) => { r.systemOfRecordId = id; }),
      systemCol(["hub"], "Hub", (r, id) => { r.hubSystemId = id; }),
      systemsCol(["consumers", "consuming systems"], "Consumers", (r, ids) => { r.consumerSystemIds = ids; }),
      cdesCol((r, ids) => { r.cdeIds = ids; }),
      textCol(["match rule"], "Match rule", (r, v) => { r.matchRule = v; }),
      textCol(["survivorship"], "Survivorship", (r, v) => { r.survivorship = v; }),
      numCol(["records"], "Records", (r, n) => { r.records = n; }),
      numCol(["duplicate %", "duplicate pct", "duplicates"], "Duplicate %", (r, n) => { r.duplicatePct = n; }),
      numCol(["tolerance %", "tolerance", "duplicate tolerance"], "Tolerance %", (r, n) => { r.duplicateTolerancePct = n; }),
      { headers: ["key attributes", "attributes"], label: "Key attributes", set: (r, v, c) => { if (!v.trim()) return; const p = parseAttributes(v, (n) => sysId(c.m, n)); p.warnings.forEach((w) => c.warn(w)); r.attributes = p.attributes; } },
      numCol(["complete %", "complete golden records %"], "Complete %", (r, n) => { r.completePct = Math.min(100, Math.max(0, n)); }),
      numCol(["steward queue", "waiting for a steward"], "Steward queue", (r, n) => { r.stewardQueue = Math.max(0, Math.round(n)); }),
    ],
    template: "Name,Domain,Owner,Steward,System of record,Hub,Consumers,Data elements,Match rule,Survivorship,Records,Duplicate %,Tolerance %,Key attributes,Complete %,Steward queue\nCustomer,Sales,Sales Data Owner,,,,,,VAT number or name + postcode,Most recently verified value,0,0,1,VAT number | Steward decides | required; Delivery address | Most recent value | required,,\n",
  },
  reference: {
    label: "Code lists", tab: "reference", nameHeaders: ["name", "code list"],
    existing: (m) => codeLists(m).map((x) => x.name), make: newCodeList, setName: (r, v) => { r.name = v; },
    cols: [
      textCol(["standard"], "Standard", (r, v) => { r.standard = v || "Internal"; }),
      roleCol(["owner", "data owner"], "Owner", (r, id) => { r.ownerRoleId = id; }),
      systemCol(["system", "maintained in"], "System", (r, id) => { r.systemId = id; }),
      numCol(["values", "number of values"], "Values", (r, n) => { r.values = n; }),
      cdesCol((r, ids) => { r.cdeIds = ids; }),
      textCol(["change process"], "Change process", (r, v) => { r.changeProcess = v; }),
      dateCol(["last reviewed"], "Last reviewed", (r, v) => { r.lastReviewed = v; }),
      dateCol(["review due", "next review"], "Review due", (r, v) => { r.reviewDue = v; }),
    ],
    template: "Name,Standard,Owner,System,Values,Data elements,Change process,Last reviewed,Review due\nCountry codes,ISO 3166,Sales Data Owner,,249,,Request to the data office,2026-01-15,2027-01-15\n",
  },
  reports: {
    label: "Reports", tab: "reports", nameHeaders: ["name", "report"],
    existing: (m) => reportAssets(m).map((x) => x.name), make: newReportAsset, setName: (r, v) => { r.name = v; },
    cols: [
      systemCol(["system", "built in"], "System", (r, id) => { r.systemId = id; }),
      roleCol(["owner", "data owner"], "Owner", (r, id) => { r.ownerRoleId = id; }),
      enumCol(["audience"], "Audience", ["board", "regulator", "external", "management", "operational"] as const, (r, v) => { r.audience = v; }),
      cdesCol((r, ids) => { r.cdeIds = ids; }),
      enumCol(["status"], "Status", ["certified", "in-review", "not-certified"] as const, (r, v) => { r.status = v; }),
      dateCol(["certified on"], "Certified on", (r, v) => { r.certifiedOn = v; }),
      dateCol(["recertify due", "recertification due"], "Recertify due", (r, v) => { r.recertifyDue = v; }),
    ],
    template: "Name,System,Owner,Audience,Data elements,Status,Certified on,Recertify due\nMonthly management pack,,Finance Data Owner,management,,not-certified,,\n",
  },
  documents: {
    label: "Documents", tab: "documents", nameHeaders: ["title", "name", "document"],
    existing: (m) => documents(m).map((x) => x.title), make: newDocument, setName: (r, v) => { r.title = v; },
    cols: [
      enumCol(["kind", "type"], "Kind", DOCUMENT_KINDS, (r, v) => { r.kind = v; }),
      textCol(["version"], "Version", (r, v) => { r.version = v || r.version; }),
      roleCol(["owner", "data owner"], "Owner", (r, id) => { r.ownerRoleId = id; }),
      roleCol(["approver", "signs off"], "Approver", (r, id) => { r.approverRoleId = id; }),
      enumCol(["status"], "Status", DOCUMENT_STATUSES, (r, v) => { r.status = v; }),
      dateCol(["approved on"], "Approved on", (r, v) => { r.approvedOn = v; }),
      dateCol(["review due", "next review"], "Review due", (r, v) => { r.reviewDue = v; }),
      textCol(["location", "link"], "Location", (r, v) => { r.location = v; }),
      textCol(["summary", "description"], "Summary", (r, v) => { r.summary = v; }),
    ],
    template: "Title,Kind,Version,Owner,Approver,Status,Approved on,Review due,Location,Summary\nData quality standard,standard,1.0,Sales Data Owner,,draft,,,,What good data means here\n",
  },
  processing: {
    label: "Processing records", tab: "processing", nameHeaders: ["name", "processing activity", "activity"],
    existing: (m) => processingActivities(m).map((x) => x.name), make: newProcessingActivity, setName: (r, v) => { r.name = v; },
    cols: [
      textCol(["purpose"], "Purpose", (r, v) => { r.purpose = v; }),
      {
        headers: ["lawful basis", "legal basis"], label: "Lawful basis",
        set: (r, v, c) => {
          if (!v.trim()) return;
          const n = norm(v);
          const hit = LAWFUL_BASES.find((b) => norm(b.id) === n || norm(b.label) === n || norm(b.label.replace(/\s*\(.*\)\s*$/, "")) === n);
          if (!hit) c.warn(`Lawful basis "${v}" is not one of ${LAWFUL_BASES.map((b) => b.label).join(", ")}, so it is left as it was.`); else r.lawfulBasis = hit.id as LawfulBasis;
        },
      },
      textCol(["data subjects"], "Data subjects", (r, v) => { r.dataSubjects = v; }),
      textCol(["data categories"], "Data categories", (r, v) => { r.dataCategories = v; }),
      textCol(["recipients"], "Recipients", (r, v) => { r.recipients = v; }),
      textCol(["transfers"], "Transfers", (r, v) => { r.transfers = v || "None"; }),
      textCol(["controller contact", "controller"], "Controller contact", (r, v) => { r.controllerContact = v; }),
      textCol(["dpo contact", "dpo", "data protection officer"], "DPO contact", (r, v) => { r.dpoContact = v; }),
      textCol(["special categories", "article 9 data"], "Special categories", (r, v) => { r.specialCategories = v; }),
      textCol(["article 9 condition", "art 9 condition"], "Article 9 condition", (r, v) => { r.art9Condition = v; }),
      {
        headers: ["transfer safeguard", "safeguard"], label: "Transfer safeguard",
        set: (r, v, c) => {
          if (!v.trim()) return;
          const n = norm(v);
          const hit = TRANSFER_SAFEGUARDS.find((t) => norm(t.id) === n || norm(t.label) === n || norm(t.label.replace(/\s*\(.*\)\s*$/, "")) === n);
          if (!hit) c.warn(`Transfer safeguard "${v}" is not one of ${TRANSFER_SAFEGUARDS.map((t) => t.label).join(", ")}, so it is left as it was.`); else r.transferSafeguard = hit.id;
        },
      },
      textCol(["retention", "erasure limit"], "Retention", (r, v) => { r.retention = v; }),
      textCol(["security", "security measures"], "Security", (r, v) => { r.security = v; }),
      systemsCol(["systems"], "Systems", (r, ids) => { r.systemIds = ids; }),
      roleCol(["owner", "data owner"], "Owner", (r, id) => { r.ownerRoleId = id; }),
      enumCol(["dpia"], "DPIA", ["done", "needed", "not-needed", "not-assessed"] as const, (r, v) => { r.dpia = v; }),
      {
        headers: ["role", "our role", "gdpr role"], label: "Role",
        set: (r, v, c) => {
          if (!v.trim()) return;
          const n = norm(v);
          const hit = PROCESSING_ROLES.find((x) => norm(x.id) === n || norm(x.label) === n || norm(x.label.replace(/\s*\(.*\)\s*$/, "")) === n);
          if (!hit) c.warn(`Role "${v}" is not one of ${PROCESSING_ROLES.map((x) => x.label).join(", ")}, so it is left as it was.`); else r.role = hit.id;
        },
      },
      textCol(["controllers served", "controllers we act for"], "Controllers served", (r, v) => { if (v) r.controllersServed = v; }),
      textCol(["processing for controllers", "processing done for each controller"], "Processing for controllers", (r, v) => { if (v) r.processingForControllers = v; }),
    ],
    template: "Name,Purpose,Lawful basis,Data subjects,Data categories,Recipients,Transfers,Retention,Security,Systems,Owner,DPIA\nCustomer orders,Fulfil and invoice orders,Contract (Art. 6(1)(b)),Customers,Name; address; order history,Carrier,None,10 years,Access control; encryption,,Sales Data Owner,not-assessed\n",
  },
  retention: {
    label: "Retention", tab: "retention", nameHeaders: ["record class", "name", "class of records"],
    existing: (m) => retentionRules(m).map((x) => x.recordClass), make: newRetentionRule, setName: (r, v) => { r.recordClass = v; },
    cols: [
      textCol(["basis", "legal basis"], "Basis", (r, v) => { r.basis = v; }),
      numCol(["months", "retention months"], "Months", (r, n) => { r.months = n; }),
      textCol(["trigger"], "Trigger", (r, v) => { r.trigger = v; }),
      enumCol(["action", "after retention"], "Action", ["delete", "anonymise", "archive", "review"] as const, (r, v) => { r.action = v; }),
      systemsCol(["systems"], "Systems", (r, ids) => { r.systemIds = ids; }),
      {
        headers: ["processing records", "processing activities"], label: "Processing records",
        set: (r, v, c) => {
          const ids: string[] = [];
          for (const n of list(v)) { const a = processingActivities(c.m).find((x) => norm(x.name) === norm(n)); if (!a) c.warn(`Processing record "${n}" is not in the model, so it is not linked.`); else if (!ids.includes(a.id)) ids.push(a.id); }
          r.processingActivityIds = ids;
        },
      },
      roleCol(["owner", "data owner"], "Owner", (r, id) => { r.ownerRoleId = id; }),
      yesNoCol(["legal hold"], "Legal hold", (r, v) => { r.legalHold = v; }),
      dateCol(["last disposal"], "Last disposal", (r, v) => { r.lastDisposal = v; }),
    ],
    template: "Record class,Basis,Months,Trigger,Action,Systems,Processing records,Owner,Legal hold,Last disposal\nSupplier invoices,Accounting law: 10 years,120,end of financial year,delete,,,Finance Data Owner,no,\n",
  },
  exceptions: {
    label: "Policy exceptions", tab: "exceptions", nameHeaders: ["exception", "title", "name", "what is allowed"],
    existing: (m) => policyExceptions(m).map((x) => x.title), make: () => newPolicyException(), setName: (r, v) => { r.title = v; },
    cols: [
      textCol(["policy", "standard"], "Policy", (r, v) => { r.policy = v; }),
      roleCol(["requester", "requested by"], "Requester", (r, id) => { r.requesterRoleId = id; }),
      textCol(["reason", "why"], "Reason", (r, v) => { r.reason = v; }),
      dateCol(["requested on", "requested"], "Requested on", (r, v) => { r.requestedOn = v; }),
      dateCol(["expires on", "expiry", "end date", "expires"], "Expires on", (r, v) => { r.expiresOn = v; }),
      enumCol(["residual risk", "risk"], "Residual risk", ["low", "medium", "high"] as const, (r, v) => { r.residualRisk = v; }),
      roleCol(["approver", "approved by"], "Approver", (r, id) => { r.approverRoleId = id; }),
      enumCol(["status"], "Status", ["requested", "approved", "rejected", "closed"] as const, (r, v) => { r.status = v; }),
    ],
    template: "Exception,Policy,Requester,Reason,Requested on,Expires on,Residual risk,Approver,Status\nLab results kept in a shared folder during the system upgrade,Data classification and handling standard,Quality Lead,The new system goes live in six weeks,2026-12-01,2027-01-31,medium,Chief Data Officer,requested\n",
  },
  incidents: {
    label: "NIS2 incidents", tab: "incidents", nameHeaders: ["incident", "title", "name", "what happened"],
    existing: (m) => nis2Incidents(m).map((x) => x.title), make: newNis2Incident, setName: (r, v) => { r.title = v; },
    cols: [
      whenCol(["detected", "detected on", "date detected", "detected at"], "Detected", (r, v) => { r.detectedOn = v; }),
      systemsCol(["systems", "affected systems", "system"], "Systems", (r, ids) => { r.systemIds = ids; }),
      yesNoCol(["significant", "significant incident"], "Significant", (r, v) => { r.significant = v; }),
      whenCol(["early warning", "early warning sent", "early warning on"], "Early warning", (r, v) => { r.earlyWarningOn = v; }),
      whenCol(["notification", "notification sent", "notified", "notified on"], "Notification", (r, v) => { r.notifiedOn = v; }),
      whenCol(["final report", "final report sent", "final report on"], "Final report", (r, v) => { r.finalReportOn = v; }),
    ],
    template: "Incident,Detected,Systems,Significant,Early warning,Notification,Final report\nMalware on a plant file server,2026-12-01 06:40,Manufacturing execution (MES),yes,2026-12-01 11:00,2026-12-03 09:15,\n",
  },
  systems: {
    label: "Systems", tab: "systems", nameHeaders: ["name", "system", "application"],
    existing: (m) => m.systems.map((x) => x.name), make: newSystem, setName: (r, v) => { r.name = v; },
    cols: [
      enumCol(["layer"], "Layer", SYSTEM_LAYERS, (r, v) => { r.layer = v; }),
      labelCol(["kind", "type"], "Kind", SYSTEM_KINDS, (r, v) => { r.kind = v; }),
      textCol(["technology", "tech", "product"], "Technology", (r, v) => { r.tech = v; }),
      roleCol(["owner", "custodian", "system owner"], "Owner", (r, id) => { r.custodianRoleId = id; }),
      enumCol(["classification"], "Classification", CLASSIFICATIONS, (r, v) => { r.classification = v; }),
      yesNoCol(["personal data"], "Personal data", (r, v) => { r.personalData = v; }),
      yesNoCol(["recovery tested", "backup tested"], "Recovery tested", (r, v) => { r.recoveryTested = v; }),
      labelCol(["nis2"], "NIS2", NIS2_STATUSES, (r, v) => { r.nis2Status = v; }),
      dateCol(["last restore test", "restore tested on"], "Last restore test", (r, v) => { r.lastRestoreTest = v; }),
      ...NIS2_MEASURES.map((k) => labelCol<DataSystem, Nis2Answer>([k.label.toLowerCase()], k.label, NIS2_ANSWERS, (r, v) => { r[k.field] = v; })),
      { headers: ["suppliers", "supplier"], label: "Suppliers", set: (r, v, c) => {
        if (!v.trim()) return;
        const p = parseSuppliers(v, (d) => isoDate(d));
        p.warnings.forEach((w) => c.warn(w));
        if (p.suppliers.length) r.suppliers = p.suppliers;
      } },
    ],
    template: `Name,Layer,Kind,Technology,Owner,Classification,Personal data,Recovery tested,NIS2,Last restore test,${NIS2_MEASURES.map((k) => k.label).join(",")},Suppliers\nQuality lab system,Source,Custom,LIMS,Quality Lead,Internal,no,no,Not assessed,,${NIS2_MEASURES.map(() => "").join(",")},Lab software vendor | 2026-03-01\n`,
  },
};

const FLOW_TEMPLATE = "From,To,Mode,Controlled,Data elements\nERP,Data warehouse,Automated,yes,\n";
const CONTRACT_TEMPLATE = "From,To,Contract status,Producer,Consumer,Schema,Freshness hours,Rules,Version,Change notice\nERP,Data warehouse,draft,Sales Data Owner,Finance Data Owner,orders_v1 (see wiki),24,,0.1,30 days notice to the consumer owner\n";
export const REGISTER_KINDS: { id: RegisterKind; label: string; tab: string }[] = [
  ...(Object.keys(SPECS) as (keyof typeof SPECS)[]).map((id) => ({ id: id as RegisterKind, label: SPECS[id].label, tab: SPECS[id].tab })),
  { id: "flows", label: "Data flows", tab: "flows" },
  { id: "contracts", label: "Data contracts", tab: "contracts" },
];
export const REGISTER_TEMPLATES: Record<RegisterKind, string> = {
  master: SPECS.master.template, reference: SPECS.reference.template, reports: SPECS.reports.template, documents: SPECS.documents.template,
  processing: SPECS.processing.template, retention: SPECS.retention.template, exceptions: SPECS.exceptions.template, incidents: SPECS.incidents.template, systems: SPECS.systems.template, flows: FLOW_TEMPLATE, contracts: CONTRACT_TEMPLATE,
};

/** The template to download; for contracts the example row names a real flow of this model that has no contract yet. */
export function registerTemplate(m: ModelState, kind: RegisterKind): string {
  if (kind === "flows") {
    const [a, b] = [m.systems.find((x) => x.layer === "Source"), m.systems.find((x) => x.layer !== "Source")];
    if (!a || !b) return FLOW_TEMPLATE;
    const q = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
    return FLOW_TEMPLATE.replace("ERP,Data warehouse,", `${q(a.name)},${q(b.name)},`);
  }
  if (kind !== "contracts") return REGISTER_TEMPLATES[kind];
  const f = (m.flows ?? []).find((x) => !x.contract || x.contract.status === "none");
  const name = (id: string) => m.systems.find((x) => x.id === id)?.name;
  const a = f && name(f.from), b = f && name(f.to);
  if (!a || !b) return CONTRACT_TEMPLATE;
  const q = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return CONTRACT_TEMPLATE.replace("ERP,Data warehouse,", `${q(a)},${q(b)},`);
}

export interface RegisterPreview {
  kind: RegisterKind;
  items: Rec[];
  skipped: { row: number; reason: string }[];
  warnings: { row: number; message: string }[];
  /** Recognised column headers as written in the file. */
  columns: string[];
  /** Rows that match an existing record by name and would change it. Applied only when the user opts in. */
  updates: UpdatePlan[];
  /** Rows that match an existing record and carry nothing new. */
  unchanged: number;
  /** Owner names that match no role; created as unnamed roles only when the user ticks "create missing roles". */
  newRoles?: string[];
  /** Where each missing role would go: the added row and the field to fill. */
  pendingRoles?: { name: string; item: number; assign: (r: Rec, id: string) => void }[];
}

/**
 * Data contracts belong to a flow, so a row names the flow (From and To systems) and the contract is set on it.
 * A flow that is not in the model is skipped. A flow that already has a contract counts as unchanged, or as an
 * update of the fields the row fills in when they differ and updating is on (the same as the other registers).
 */
const CONTRACT_LABEL: Record<string, string> = { status: "Contract status", producerRoleId: "Producer", consumerRoleId: "Consumer", schema: "Schema", freshnessHours: "Freshness hours", ruleIds: "Rules", version: "Version", changeNotice: "Change notice" };

function previewContracts(m: ModelState, text: string, opts: { update?: boolean } = {}): RegisterPreview {
  const out: RegisterPreview = { kind: "contracts", items: [], skipped: [], warnings: [], columns: [], updates: [], unchanged: 0 };
  const rows = parseTable(text);
  if (!rows.length) return { ...out, skipped: [{ row: 1, reason: "Nothing to import: paste a table with a header row." }] };
  const header = rows[0]!;
  const idx = (names: string[]) => header.findIndex((h) => names.includes(norm(h)));
  const fromAt = idx(["from", "source", "producer system"]), toAt = idx(["to", "target", "consumer system"]);
  if (fromAt < 0 || toAt < 0) return { ...out, skipped: [{ row: 1, reason: 'Name the columns "From" and "To" (the two systems of the flow).' }] };
  const stAt = idx(["contract status", "status"]);
  const defs: { headers: string[]; label: string; set: (c: DataContract, v: string, ctx: Ctx) => void }[] = [
    { headers: ["producer"], label: "Producer", set: (c, v, ctx) => { const id = matchRole(ctx.m, v); if (!id) ctx.warn(`Producer "${v}" matches no role, so it is left empty.`); c.producerRoleId = id; } },
    { headers: ["consumer"], label: "Consumer", set: (c, v, ctx) => { const id = matchRole(ctx.m, v); if (!id) ctx.warn(`Consumer "${v}" matches no role, so it is left empty.`); c.consumerRoleId = id; } },
    { headers: ["schema"], label: "Schema", set: (c, v) => { c.schema = v; } },
    { headers: ["freshness hours", "freshness"], label: "Freshness hours", set: (c, v, ctx) => { const n = num(v); if (n === null) ctx.warn(`Freshness hours "${v}" is not a number, so it is left empty.`); else c.freshnessHours = n; } },
    { headers: ["rules", "quality rules"], label: "Rules", set: (c, v, ctx) => { for (const n of list(v)) { const r = (ctx.m.dqRules ?? []).find((x) => norm(x.name) === norm(n)); if (!r) ctx.warn(`Rule "${n}" is not in the model, so it is not linked.`); else if (!c.ruleIds.includes(r.id)) c.ruleIds.push(r.id); } } },
    { headers: ["version"], label: "Version", set: (c, v) => { c.version = v || c.version; } },
    { headers: ["change notice"], label: "Change notice", set: (c, v) => { c.changeNotice = v; } },
  ];
  const cols = defs.map((d) => ({ d, at: idx(d.headers) })).filter((x) => x.at >= 0);
  out.columns = [header[fromAt]!, header[toAt]!, ...(stAt >= 0 ? [header[stAt]!] : []), ...cols.map((x) => header[x.at]!)];
  const seen = new Set<string>();
  rows.slice(1, 1 + 2000).forEach((r, i) => {
    const rowNo = i + 2;
    const from = (r[fromAt] ?? "").trim(), to = (r[toAt] ?? "").trim();
    if (!from || !to) { out.skipped.push({ row: rowNo, reason: "From and To are both needed." }); return; }
    const a = sysId(m, from), b = sysId(m, to);
    const flow = a && b ? (m.flows ?? []).find((f) => f.from === a && f.to === b) : undefined;
    if (!flow) { out.skipped.push({ row: rowNo, reason: `No flow from "${from}" to "${to}" in the model. Add the hop in the Catalogue first.` }); return; }
    if (seen.has(flow.id)) { out.skipped.push({ row: rowNo, reason: `"${from}" to "${to}" appears earlier in the sheet.` }); return; }
    seen.add(flow.id);
    const existing = flow.contract && flow.contract.status !== "none" ? flow.contract : undefined;
    // No contract in the row and none on the flow: the same as the model, so nothing to add or skip.
    if (!existing && stAt >= 0 && norm(r[stAt] ?? "") === "none") { out.unchanged++; return; }
    const c = existing ? structuredClone(existing) : emptyContract();
    // Warnings only matter for rows that will change something: new contracts, or updates the person opted in to.
    const ctx: Ctx = { m, warn: (message) => { if (!existing || opts.update) out.warnings.push({ row: rowNo, message }); } };
    if (stAt >= 0 && (r[stAt] ?? "").trim()) {
      const hit = (["none", "draft", "agreed"] as const).find((o) => norm(o) === norm(r[stAt]!));
      if (!hit) ctx.warn(`Contract status "${r[stAt]}" is not none, draft or agreed, so ${existing ? "the status is left as it is" : "draft is used"}.`); else c.status = hit;
    }
    for (const { d, at } of cols) { const v = (r[at] ?? "").trim(); if (v) d.set(c, v, ctx); }
    if (!existing) { out.items.push({ id: flow.id, contract: c } as Rec); return; }
    const exRec = existing as unknown as Record<string, unknown>, nwRec = c as unknown as Record<string, unknown>;
    const keys = changedKeys(exRec, nwRec);
    if (!keys.length) { out.unchanged++; return; }
    if (!opts.update) out.skipped.push({ row: rowNo, reason: EXISTING_REASON });
    out.updates.push({ id: flow.id, name: `${from} → ${to}`, row: rowNo, changes: keys.map((k) => ({ column: CONTRACT_LABEL[k] ?? k, from: describeValue(m, exRec[k]), to: describeValue(m, nwRec[k]) })), patch: { contract: c } });
  });
  return out;
}

/**
 * Data flows are the hops of the lineage, named by their two systems (From, To), so they have their own reader.
 * A hop between systems that are not in the model is skipped (import the systems first); an existing hop counts as
 * unchanged, or as an update when the mode, the control or the data elements differ and updating is on.
 */
function previewFlows(m: ModelState, text: string, opts: { update?: boolean }): RegisterPreview {
  const out: RegisterPreview = { kind: "flows", items: [], skipped: [], warnings: [], columns: [], updates: [], unchanged: 0 };
  const rows = parseTable(text);
  if (!rows.length) return { ...out, skipped: [{ row: 1, reason: "Nothing to import: paste a table with a header row." }] };
  const header = rows[0]!;
  const idx = (names: string[]) => header.findIndex((h) => names.includes(norm(h)));
  const fromAt = idx(["from", "source", "producer system"]), toAt = idx(["to", "target", "consumer system"]);
  if (fromAt < 0 || toAt < 0) return { ...out, skipped: [{ row: 1, reason: 'Name the columns "From" and "To" (the two systems of the flow).' }] };
  const modeAt = idx(["mode", "transfer"]), ctlAt = idx(["controlled", "reconciled", "control"]), cdeAt = idx(["data elements", "critical data elements", "cdes", "elements"]);
  out.columns = [fromAt, toAt, modeAt, ctlAt, cdeAt].filter((i) => i >= 0).map((i) => header[i]!);
  const seen = new Set<string>();
  rows.slice(1, 1 + 2000).forEach((r, i) => {
    const rowNo = i + 2;
    const warn = (message: string) => out.warnings.push({ row: rowNo, message });
    const from = (r[fromAt] ?? "").trim(), to = (r[toAt] ?? "").trim();
    if (!from && !to) return;
    if (!from || !to) { out.skipped.push({ row: rowNo, reason: "From and To are both needed." }); return; }
    const a = sysId(m, from), b = sysId(m, to);
    if (!a || !b) { out.skipped.push({ row: rowNo, reason: `"${!a ? from : to}" is not a system in the model. Import or add the system first.` }); return; }
    if (a === b) { out.skipped.push({ row: rowNo, reason: "From and To are the same system." }); return; }
    const key = `${a}>${b}`;
    if (seen.has(key)) { out.skipped.push({ row: rowNo, reason: `"${from}" to "${to}" appears earlier in the sheet.` }); return; }
    seen.add(key);
    const patch: Partial<DataFlow> = {};
    const modeRaw = modeAt >= 0 ? (r[modeAt] ?? "").trim() : "";
    if (modeRaw) { const hit = (["Automated", "Manual"] as const).find((o) => norm(o) === norm(modeRaw)); if (hit) patch.mode = hit; else warn(`Mode "${modeRaw}" is not Automated or Manual, so it is left as it is.`); }
    const ctlRaw = ctlAt >= 0 ? (r[ctlAt] ?? "").trim() : "";
    if (ctlRaw) { const v = yesNo(ctlRaw); if (v === null) warn(`Controlled "${ctlRaw}" is not yes or no, so it is left as it is.`); else patch.controlled = v; }
    if (cdeAt >= 0 && (r[cdeAt] ?? "").trim()) {
      const ids: string[] = [];
      for (const n of list(r[cdeAt]!)) { const c = m.cdes.find((x) => norm(x.name) === norm(n)); if (!c) warn(`Data element "${n}" is not in the model, so it is not linked.`); else if (!ids.includes(c.id)) ids.push(c.id); }
      if (ids.length) patch.cdeIds = ids;
    }
    const ex = m.flows.find((f) => f.from === a && f.to === b);
    if (!ex) { out.items.push({ id: newId("flow"), from: a, to: b, cdeIds: [], mode: "Automated", controlled: false, ...patch } as unknown as Rec); return; }
    const exRec = ex as unknown as Record<string, unknown>;
    const keys = (Object.keys(patch) as (keyof DataFlow)[]).filter((k) => !sameValue(exRec[k], patch[k]));
    if (!keys.length) { out.unchanged++; return; }
    if (!opts.update) out.skipped.push({ row: rowNo, reason: EXISTING_REASON });
    const label: Record<string, string> = { mode: "Mode", controlled: "Controlled", cdeIds: "Data elements" };
    out.updates.push({ id: ex.id, name: `${from} → ${to}`, row: rowNo, changes: keys.map((k) => ({ column: label[k]!, from: describeValue(m, exRec[k]), to: describeValue(m, patch[k]) })), patch: Object.fromEntries(keys.map((k) => [k, patch[k]])) });
  });
  return out;
}

/** The existing records of a register, in the same order as `spec.existing`. */
function recordsOf(m: ModelState, kind: RegisterKind): Rec[] {
  switch (kind) {
    case "master": return masterEntities(m);
    case "reference": return codeLists(m);
    case "reports": return reportAssets(m);
    case "documents": return documents(m);
    case "processing": return processingActivities(m);
    case "retention": return retentionRules(m);
    case "exceptions": return policyExceptions(m);
    case "incidents": return nis2Incidents(m);
    case "systems": return m.systems;
    case "flows": case "contracts": return m.flows as unknown as Rec[];
    default: return [];
  }
}

/**
 * What a row would change on the record with the same name. Each column's setter runs on a blank record (the new value)
 * and on a copy of the existing one (to see which fields it touches); an empty cell is ignored and a value the setter
 * could not read keeps the old one.
 */
function planRegisterUpdate(m: ModelState, spec: Spec<Rec & Record<string, unknown>>, ex: Rec, name: string, r: string[], cols: { c: Col<Rec & Record<string, unknown>>; at: number }[], rowNo: number, warn: (msg: string) => void): UpdatePlan {
  const cur = ex as unknown as Record<string, unknown>;
  const blank0 = spec.make(); spec.setName(blank0, name);
  const patch: Record<string, unknown> = {};
  const changes: FieldChange[] = [];
  for (const { c, at } of cols) {
    const v = (r[at] ?? "").trim();
    if (!v) continue;
    const warns: string[] = [];
    const cand = structuredClone(blank0);
    c.set(cand, v, { m, warn: (x) => warns.push(x) });
    if (warns.length) { warn(`${c.label} "${v}" was not recognised, so the existing value is kept.`); continue; }
    const probe = structuredClone(ex) as Rec & Record<string, unknown>;
    c.set(probe, v, { m, warn: () => {} });
    const keys = new Set([...changedKeys(blank0 as never, cand as never), ...changedKeys(cur, probe as never)]);
    keys.delete("id");
    for (const k of keys) {
      const next = (cand as Record<string, unknown>)[k];
      if (sameValue(cur[k], next) || k in patch) continue;
      patch[k] = next;
      changes.push({ column: c.label, from: describeValue(m, cur[k]), to: describeValue(m, next) });
    }
  }
  return { id: ex.id, name, row: rowNo, changes, patch };
}

export function previewRegister(m: ModelState, kind: RegisterKind, text: string, opts: { update?: boolean } = {}): RegisterPreview {
  if (kind === "contracts") return previewContracts(m, text, opts);
  if (kind === "flows") return previewFlows(m, text, opts);
  const spec = SPECS[kind] as unknown as Spec<Rec & Record<string, unknown>>;
  const empty: RegisterPreview = { kind, items: [], skipped: [], warnings: [], columns: [], updates: [], unchanged: 0 };
  const rows = parseTable(text);
  if (!rows.length) return { ...empty, skipped: [{ row: 1, reason: "Nothing to import: paste a table with a header row." }] };
  const header = rows[0]!;
  const idx = (names: string[]) => header.findIndex((h) => names.includes(norm(h)));
  const nameAt = idx(spec.nameHeaders);
  if (nameAt < 0) return { ...empty, skipped: [{ row: 1, reason: `No name column. Name the first column "${spec.nameHeaders[0] === "title" ? "Title" : "Name"}".` }] };
  const used = [header[nameAt]!];
  const cols = spec.cols.map((c) => ({ c, at: idx(c.headers) })).filter((x) => x.at >= 0);
  for (const x of cols) used.push(header[x.at]!);
  const existingNames = spec.existing(m);
  const existingRecs = recordsOf(m, kind);
  const existingByName = new Map<string, Rec>();
  existingNames.forEach((n, i) => { const rec = existingRecs[i]; if (rec && !existingByName.has(norm(n))) existingByName.set(norm(n), rec); });
  const seen = new Set<string>();
  const out: RegisterPreview = { kind, items: [], skipped: [], warnings: [], columns: used, updates: [], unchanged: 0 };
  rows.slice(1, 1 + 2000).forEach((r, i) => {
    const rowNo = i + 2;
    const name = (r[nameAt] ?? "").trim();
    if (!name) { out.skipped.push({ row: rowNo, reason: "No name." }); return; }
    const key = norm(name);
    if (seen.has(key)) { out.skipped.push({ row: rowNo, reason: `"${name}" appears more than once in the sheet.` }); return; }
    seen.add(key);
    const ex = existingByName.get(key);
    if (ex) {
      const plan = planRegisterUpdate(m, spec, ex, name, r, cols, rowNo, opts.update ? (message) => out.warnings.push({ row: rowNo, message }) : () => {});
      if (plan.changes.length) out.updates.push(plan); else out.unchanged++;
      if (!opts.update) out.skipped.push({ row: rowNo, reason: EXISTING_REASON });
      return;
    }
    const rec = spec.make();
    spec.setName(rec, name);
    const item = out.items.length;
    const ctx: Ctx = {
      m, warn: (message) => out.warnings.push({ row: rowNo, message }),
      missingRole: (roleName, assign) => {
        out.pendingRoles = [...(out.pendingRoles ?? []), { name: roleName, item, assign }];
        if (!(out.newRoles ?? []).some((x) => norm(x) === norm(roleName))) out.newRoles = [...(out.newRoles ?? []), roleName];
      },
    };
    for (const { c, at } of cols) c.set(rec as never, (r[at] ?? "").trim(), ctx);
    out.items.push(rec);
  });
  return out;
}

/** Add the previewed rows to the model (call inside the store's edit). */
export function applyRegister(m: ModelState, p: RegisterPreview, opts: { createRoles?: boolean } = {}): number {
  const items = structuredClone(p.items);
  if (opts.createRoles && p.newRoles?.length) {
    // Same as the glossary import: a missing owner becomes an unnamed template role in the owners' body.
    const bodyId = m.bodies.find((b) => b.id === "b-owners")?.id ?? m.bodies[0]?.id ?? "";
    const ids = new Map<string, string>();
    for (const name of p.newRoles) {
      const id = matchRole(m, name) ?? (() => { const r: Role = { id: newId("r"), name, bodyId, holder: null, capacity: 0, template: true }; m.roles.push(r); return r.id; })();
      ids.set(norm(name), id);
    }
    for (const pr of p.pendingRoles ?? []) { const it = items[pr.item]; const id = ids.get(norm(pr.name)); if (it && id) pr.assign(it, id); }
  }
  if (p.kind === "contracts") {
    for (const it of items as unknown as { id: string; contract: DataContract }[]) { const f = (m.flows ?? []).find((x) => x.id === it.id); if (f) f.contract = it.contract; }
    return items.length;
  }
  if (p.kind === "master") m.masterEntities = [...masterEntities(m), ...(items as MasterEntity[])];
  else if (p.kind === "reference") m.codeLists = [...codeLists(m), ...(items as CodeList[])];
  else if (p.kind === "reports") m.reports = [...reportAssets(m), ...(items as ReportAsset[])];
  else if (p.kind === "documents") m.documents = [...documents(m), ...(items as DocumentRecord[])];
  else if (p.kind === "processing") m.processingActivities = [...processingActivities(m), ...(items as ProcessingActivity[])];
  else if (p.kind === "systems") m.systems = [...m.systems, ...(items as DataSystem[])];
  else if (p.kind === "exceptions") m.policyExceptions = [...policyExceptions(m), ...(items as PolicyException[])];
  else if (p.kind === "incidents") m.nis2Incidents = [...nis2Incidents(m), ...(items as Nis2Incident[])];
  else if (p.kind === "flows") m.flows = [...m.flows, ...(items as unknown as DataFlow[])];
  else m.retentionRules = [...retentionRules(m), ...(items as RetentionRule[])];
  return items.length;
}

/** Change the records the preview matched by name (call inside the store's edit, only when the user opted in). Returns how many changed. */
export function applyRegisterUpdates(m: ModelState, p: RegisterPreview): number {
  const recs = recordsOf(m, p.kind) as (Rec & Record<string, unknown>)[];
  let n = 0;
  for (const u of p.updates) {
    const rec = recs.find((x) => x.id === u.id);
    if (!rec || !u.changes.length) continue;
    Object.assign(rec, structuredClone(u.patch));
    n++;
  }
  return n;
}
