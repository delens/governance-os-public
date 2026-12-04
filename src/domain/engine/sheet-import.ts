/**
 * Import glossary terms or critical data elements from a spreadsheet: pasted from Excel (tab-separated)
 * or a CSV file (comma or semicolon). Pure: parse, preview, then apply to a model.
 */
import type { Classification, DataElement, Domain, GlossaryTerm, ModelState, TermStatus } from "../types";
import { CLASSIFICATIONS, DOMAINS, TERM_STATUSES } from "../types";
import { newId } from "./ids";

export type SheetKind = "terms" | "cdes";
export const MAX_IMPORT_ROWS = 2000;

/** Split text into rows and cells. Tab wins (a paste from Excel), then semicolon, then comma. Quotes follow CSV rules. */
export function parseTable(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const firstLine = src.split("\n").find((l) => l.trim() !== "") ?? "";
  const delim = firstLine.includes("\t") ? "\t" : (firstLine.split(";").length > firstLine.split(",").length ? ";" : ",");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
      } else cell += c;
    } else if (c === '"' && cell.trim() === "") { quoted = true; cell = ""; }
    else if (c === delim) { row.push(cell.trim()); cell = ""; }
    else if (c === "\n") { row.push(cell.trim()); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell.trim()); rows.push(row); }
  return rows.filter((r) => r.some((x) => x !== ""));
}

type Field = "name" | "definition" | "domain" | "owner" | "steward" | "status" | "synonyms" | "classification" | "certified" | "reports";
const HEADERS: Record<Field, string[]> = {
  name: ["name", "term", "business term", "term name", "data element", "critical data element", "cde", "cde name", "element"],
  definition: ["definition", "description", "meaning"],
  domain: ["domain", "business domain", "area", "data domain"],
  owner: ["owner", "data owner", "accountable", "business owner"],
  steward: ["steward", "data steward"],
  status: ["status", "term status"],
  synonyms: ["synonyms", "synonym", "aliases", "also known as"],
  classification: ["classification", "confidentiality", "sensitivity"],
  certified: ["certified", "certification"],
  reports: ["reports", "regulatory reports", "used in", "used in reports"],
};
const norm = (s: string) => s.toLowerCase().replace(/[_\-*]+/g, " ").replace(/\s+/g, " ").trim();

export function mapHeaders(header: string[]): Partial<Record<Field, number>> {
  const out: Partial<Record<Field, number>> = {};
  header.forEach((h, i) => {
    const n = norm(h);
    for (const f of Object.keys(HEADERS) as Field[]) if (out[f] === undefined && HEADERS[f].includes(n)) { out[f] = i; break; }
  });
  return out;
}

const DOMAIN_WORDS: [RegExp, Domain][] = [
  [/^(finance|financial|accounting|controlling|treasury)$/, "Finance"],
  [/^(sales|commercial|revenue)$/, "Sales"],
  [/^(supply chain|procurement|purchasing|logistics|sourcing|supplier|suppliers)$/, "Supply Chain"],
  [/^(customer|customers|crm|marketing|service)$/, "Customer"],
  [/^(operations|operation|production|manufacturing|quality|plant|engineering)$/, "Operations"],
  [/^(it|technology|information technology|data platform)$/, "IT"],
  [/^(hr|human resources|people|workforce)$/, "HR"],
];
export function toDomain(v: string): Domain | null {
  const n = norm(v);
  if (!n) return null;
  const exact = DOMAINS.find((d) => d.toLowerCase() === n);
  if (exact) return exact;
  return DOMAIN_WORDS.find(([re]) => re.test(n))?.[1] ?? null;
}

/** A role by its name or by the named person who holds it (case-insensitive). */
export function matchRole(m: ModelState, v: string): string | null {
  const n = norm(v);
  if (!n) return null;
  return (m.roles.find((r) => norm(r.name) === n) ?? m.roles.find((r) => r.holder && norm(r.holder) === n))?.id ?? null;
}

const list = (v: string) => v.split(/[;|]/).map((s) => s.trim()).filter(Boolean);
const yes = (v: string) => /^(yes|y|true|1|certified|x)$/i.test(v.trim());

export interface SheetPreview<T> {
  kind: SheetKind;
  items: T[];
  /** Row numbers are as in the sheet (header = row 1). */
  skipped: { row: number; reason: string }[];
  warnings: { row: number; message: string }[];
  /** Column headers that were recognised, by field. */
  columns: Partial<Record<Field, string>>;
}
export type AnyPreview = SheetPreview<GlossaryTerm> | SheetPreview<DataElement>;

export function previewSheet(m: ModelState, kind: SheetKind, text: string, defaultDomain: Domain, now = new Date()): AnyPreview {
  const rows = parseTable(text);
  const empty = { kind, items: [], skipped: [], warnings: [], columns: {} };
  if (!rows.length) return { ...empty, skipped: [{ row: 1, reason: "Nothing to import: paste a table with a header row." }] } as AnyPreview;
  const header = rows[0]!;
  const col = mapHeaders(header);
  const columns = Object.fromEntries(Object.entries(col).map(([f, i]) => [f, header[i!]!])) as Partial<Record<Field, string>>;
  if (col.name === undefined) {
    return { ...empty, columns, skipped: [{ row: 1, reason: `No name column. Name the first column "Name" (or "${kind === "terms" ? "Term" : "Data element"}").` }] } as AnyPreview;
  }
  const at = (r: string[], f: Field) => (col[f] === undefined ? "" : (r[col[f]!] ?? "").trim());
  const seen = new Set((kind === "terms" ? m.terms : m.cdes).map((x) => norm(x.name)));
  const skipped: SheetPreview<unknown>["skipped"] = [];
  const warnings: SheetPreview<unknown>["warnings"] = [];
  const today = now.toISOString().slice(0, 10);
  const items: (GlossaryTerm | DataElement)[] = [];
  const body = rows.slice(1);
  if (body.length > MAX_IMPORT_ROWS) skipped.push({ row: MAX_IMPORT_ROWS + 2, reason: `Only the first ${MAX_IMPORT_ROWS} rows are imported at once; ${body.length - MAX_IMPORT_ROWS} left out.` });
  body.slice(0, MAX_IMPORT_ROWS).forEach((r, i) => {
    const rowNo = i + 2;
    const name = at(r, "name");
    if (!name) { skipped.push({ row: rowNo, reason: "No name." }); return; }
    if (seen.has(norm(name))) { skipped.push({ row: rowNo, reason: `"${name}" is already in the model or earlier in the sheet.` }); return; }
    seen.add(norm(name));
    const rawDomain = at(r, "domain");
    let domain = toDomain(rawDomain);
    if (!domain) {
      domain = defaultDomain;
      if (rawDomain) warnings.push({ row: rowNo, message: `Domain "${rawDomain}" is not one of ${DOMAINS.join(", ")}; set to ${defaultDomain}.` });
    }
    const role = (f: "owner" | "steward") => {
      const v = at(r, f);
      const id = matchRole(m, v);
      if (v && !id) warnings.push({ row: rowNo, message: `${f === "owner" ? "Owner" : "Steward"} "${v}" matches no role or named person; left empty.` });
      return id;
    };
    const ownerRoleId = role("owner");
    const stewardRoleId = role("steward");
    if (kind === "terms") {
      const definition = at(r, "definition");
      if (!definition) warnings.push({ row: rowNo, message: `"${name}" has no definition yet.` });
      const rawStatus = at(r, "status");
      let status: TermStatus = TERM_STATUSES.find((s) => s.toLowerCase() === rawStatus.toLowerCase()) ?? "Draft";
      if (rawStatus && status === "Draft" && rawStatus.toLowerCase() !== "draft") warnings.push({ row: rowNo, message: `Status "${rawStatus}" is not one of ${TERM_STATUSES.join(", ")}; set to Draft.` });
      if (status === "Approved" && !definition) { status = "Draft"; warnings.push({ row: rowNo, message: `"${name}" is marked Approved but has no definition; imported as Draft.` }); }
      const rawClass = at(r, "classification");
      const classification: Classification = CLASSIFICATIONS.find((c) => c.toLowerCase() === rawClass.toLowerCase()) ?? "Internal";
      if (rawClass && classification.toLowerCase() !== rawClass.toLowerCase()) warnings.push({ row: rowNo, message: `Classification "${rawClass}" is not one of ${CLASSIFICATIONS.join(", ")}; set to Internal.` });
      items.push({
        id: newId("t"), name, definition, domain, status, ownerRoleId, stewardRoleId, cdeIds: [], synonyms: list(at(r, "synonyms")), classification,
        updated: today, reviewDue: today, history: [{ at: now.toISOString(), status, note: "Imported from a spreadsheet" }],
      } satisfies GlossaryTerm);
    } else {
      items.push({
        id: newId("cde"), name, domain, ownerRoleId, stewardRoleId, regulatoryReports: list(at(r, "reports")), lineageCoverage: 0, certified: yes(at(r, "certified")),
      } satisfies DataElement);
    }
  });
  return { kind, items, skipped, warnings, columns } as AnyPreview;
}

/** Add the previewed items to the model (call inside the store's edit). */
export function applySheet(m: ModelState, p: AnyPreview): number {
  if (p.kind === "terms") m.terms.push(...(p.items as GlossaryTerm[]));
  else m.cdes.push(...(p.items as DataElement[]));
  return p.items.length;
}

export const TEMPLATES: Record<SheetKind, string> = {
  terms: "Name,Definition,Domain,Owner,Steward,Status,Synonyms,Classification\nActive customer,A customer with at least one invoiced order in the last 12 months.,Sales,Sales Data Owner,,Draft,Active account,Internal\n",
  cdes: "Name,Domain,Owner,Steward,Certified,Reports\nSupplier Lead Time,Supply Chain,Supply Chain Data Owner,,no,Supplier scorecard\n",
};
