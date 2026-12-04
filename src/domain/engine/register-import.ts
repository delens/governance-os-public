/**
 * Import register lists (master data, code lists, reports, documents) from a spreadsheet or CSV.
 * The columns are the ones the register exports write, so an exported file can be added to another model.
 * Pure: parse, preview, then apply. Rows whose name already exists are skipped; unknown owners, systems
 * and data elements become notes, never new records.
 */
import { DOMAINS } from "../types";
import type { CodeList, DocumentRecord, Domain, MasterEntity, ModelState, ReportAsset } from "../types";
import { DOCUMENT_KINDS, DOCUMENT_STATUSES } from "../types";
import { documents, newDocument } from "./documents";
import { codeLists, masterEntities, newCodeList, newMasterEntity, newReportAsset, reportAssets } from "./registers";
import { matchRole, parseTable, toDomain } from "./sheet-import";

export type RegisterKind = "master" | "reference" | "reports" | "documents";
type Rec = { id: string };
type Ctx = { m: ModelState; warn: (msg: string) => void };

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
    if (!id) c.warn(`${label} "${v}" matches no role, so it is left empty.`);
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
const domainCol = <T,>(field: (r: T, d: Domain) => void): Col<T> => ({
  headers: ["domain", "business domain", "area"], label: "Domain",
  set: (r, v, c) => { if (!v.trim()) return; const d = toDomain(v); if (!d) c.warn(`Domain "${v}" is not one of ${DOMAINS.join(", ")}, so it is left as it was.`); else field(r, d); },
});

const SPECS: { master: Spec<MasterEntity>; reference: Spec<CodeList>; reports: Spec<ReportAsset>; documents: Spec<DocumentRecord> } = {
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
    ],
    template: "Name,Domain,Owner,Steward,System of record,Hub,Consumers,Data elements,Match rule,Survivorship,Records,Duplicate %,Tolerance %\nCustomer,Sales,Sales Data Owner,,,,,,VAT number or name + postcode,Most recently verified value,0,0,1\n",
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
};

export const REGISTER_KINDS: { id: RegisterKind; label: string; tab: string }[] = (Object.keys(SPECS) as RegisterKind[]).map((id) => ({ id, label: SPECS[id].label, tab: SPECS[id].tab }));
export const REGISTER_TEMPLATES: Record<RegisterKind, string> = { master: SPECS.master.template, reference: SPECS.reference.template, reports: SPECS.reports.template, documents: SPECS.documents.template };

export interface RegisterPreview {
  kind: RegisterKind;
  items: Rec[];
  skipped: { row: number; reason: string }[];
  warnings: { row: number; message: string }[];
  /** Recognised column headers as written in the file. */
  columns: string[];
}

export function previewRegister(m: ModelState, kind: RegisterKind, text: string): RegisterPreview {
  const spec = SPECS[kind] as unknown as Spec<Rec & Record<string, unknown>>;
  const empty: RegisterPreview = { kind, items: [], skipped: [], warnings: [], columns: [] };
  const rows = parseTable(text);
  if (!rows.length) return { ...empty, skipped: [{ row: 1, reason: "Nothing to import: paste a table with a header row." }] };
  const header = rows[0]!;
  const idx = (names: string[]) => header.findIndex((h) => names.includes(norm(h)));
  const nameAt = idx(spec.nameHeaders);
  if (nameAt < 0) return { ...empty, skipped: [{ row: 1, reason: `No name column. Name the first column "${spec.nameHeaders[0] === "title" ? "Title" : "Name"}".` }] };
  const used = [header[nameAt]!];
  const cols = spec.cols.map((c) => ({ c, at: idx(c.headers) })).filter((x) => x.at >= 0);
  for (const x of cols) used.push(header[x.at]!);
  const seen = new Set(spec.existing(m).map(norm));
  const out: RegisterPreview = { kind, items: [], skipped: [], warnings: [], columns: used };
  rows.slice(1, 1 + 2000).forEach((r, i) => {
    const rowNo = i + 2;
    const name = (r[nameAt] ?? "").trim();
    if (!name) { out.skipped.push({ row: rowNo, reason: "No name." }); return; }
    if (seen.has(norm(name))) { out.skipped.push({ row: rowNo, reason: `"${name}" is already in the model or earlier in the sheet.` }); return; }
    seen.add(norm(name));
    const rec = spec.make();
    spec.setName(rec, name);
    const ctx: Ctx = { m, warn: (message) => out.warnings.push({ row: rowNo, message }) };
    for (const { c, at } of cols) c.set(rec as never, (r[at] ?? "").trim(), ctx);
    out.items.push(rec);
  });
  return out;
}

/** Add the previewed rows to the model (call inside the store's edit). */
export function applyRegister(m: ModelState, p: RegisterPreview): number {
  const items = structuredClone(p.items);
  if (p.kind === "master") m.masterEntities = [...masterEntities(m), ...(items as MasterEntity[])];
  else if (p.kind === "reference") m.codeLists = [...codeLists(m), ...(items as CodeList[])];
  else if (p.kind === "reports") m.reports = [...reportAssets(m), ...(items as ReportAsset[])];
  else m.documents = [...documents(m), ...(items as DocumentRecord[])];
  return items.length;
}
