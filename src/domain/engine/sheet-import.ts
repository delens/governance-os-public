/**
 * Import glossary terms or critical data elements from a spreadsheet: pasted from Excel (tab-separated)
 * or a CSV file (comma or semicolon). Pure: parse, preview, then apply to a model.
 */
import type { Classification, DataElement, Domain, GlossaryTerm, ModelState, Role, TermStatus } from "../types";
import { CLASSIFICATIONS, DOMAINS, TERM_STATUSES } from "../types";
import { newId } from "./ids";
import { describeValue, sameValue, type FieldChange, type UpdatePlan, EXISTING_REASON } from "./update-plan";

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

type Field = "name" | "definition" | "domain" | "owner" | "steward" | "status" | "synonyms" | "classification" | "certified" | "reports" | "reviewDue" | "elements";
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
  reviewDue: ["review due", "next review", "review date", "next review date"],
  elements: ["data elements", "critical data elements", "cdes", "linked data elements", "linked cdes", "linked elements"],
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
  /** Owner or steward names that match no role, most used first. Created only when the user opts in. */
  newRoles: { key: string; name: string; rows: number[]; domain: Domain }[];
  /** Where each new role would go: item index, field, and the key of the new role. */
  pending: { index: number; field: "ownerRoleId" | "stewardRoleId"; key: string }[];
  /** Rows that match an existing record by name and would change it. Applied only when the user opts in. */
  updates: UpdatePlan[];
  /** Rows that match an existing record and carry nothing new. */
  unchanged: number;
}
export type AnyPreview = SheetPreview<GlossaryTerm> | SheetPreview<DataElement>;

export function previewSheet(m: ModelState, kind: SheetKind, text: string, defaultDomain: Domain, now = new Date(), opts: { update?: boolean } = {}): AnyPreview {
  const rows = parseTable(text);
  const empty = { kind, items: [], skipped: [], warnings: [], columns: {}, newRoles: [], pending: [], updates: [], unchanged: 0 };
  if (!rows.length) return { ...empty, skipped: [{ row: 1, reason: "Nothing to import: paste a table with a header row." }] } as AnyPreview;
  const header = rows[0]!;
  const col = mapHeaders(header);
  const columns = Object.fromEntries(Object.entries(col).map(([f, i]) => [f, header[i!]!])) as Partial<Record<Field, string>>;
  if (col.name === undefined) {
    return { ...empty, columns, skipped: [{ row: 1, reason: `No name column. Name the first column "Name" (or "${kind === "terms" ? "Term" : "Data element"}").` }] } as AnyPreview;
  }
  const at = (r: string[], f: Field) => (col[f] === undefined ? "" : (r[col[f]!] ?? "").trim());
  const existingByName = new Map<string, GlossaryTerm | DataElement>();
  for (const x of (kind === "terms" ? m.terms : m.cdes)) if (!existingByName.has(norm(x.name))) existingByName.set(norm(x.name), x);
  const seen = new Set<string>();
  const updates: UpdatePlan[] = [];
  let unchanged = 0;
  const skipped: SheetPreview<unknown>["skipped"] = [];
  const warnings: SheetPreview<unknown>["warnings"] = [];
  const today = now.toISOString().slice(0, 10);
  const items: (GlossaryTerm | DataElement)[] = [];
  const unmatched = new Map<string, { name: string; rows: number[]; domains: Domain[] }>();
  const pending: SheetPreview<unknown>["pending"] = [];
  const body = rows.slice(1);
  if (body.length > MAX_IMPORT_ROWS) skipped.push({ row: MAX_IMPORT_ROWS + 2, reason: `Only the first ${MAX_IMPORT_ROWS} rows are imported at once; ${body.length - MAX_IMPORT_ROWS} left out.` });
  body.slice(0, MAX_IMPORT_ROWS).forEach((r, i) => {
    const rowNo = i + 2;
    const name = at(r, "name");
    if (!name) { skipped.push({ row: rowNo, reason: "No name." }); return; }
    const key = norm(name);
    const ex = existingByName.get(key);
    if (seen.has(key)) { skipped.push({ row: rowNo, reason: `"${name}" appears more than once in the sheet.` }); return; }
    seen.add(key);
    if (ex) {
      const plan = planUpdate(m, kind, ex, (f) => at(r, f), rowNo, opts.update ? (message) => warnings.push({ row: rowNo, message }) : () => {}, now);
      if (plan.changes.length) updates.push(plan); else unchanged++;
      if (!opts.update) skipped.push({ row: rowNo, reason: EXISTING_REASON });
      return;
    }
    const rawDomain = at(r, "domain");
    let domain = toDomain(rawDomain);
    if (!domain) {
      domain = defaultDomain;
      if (rawDomain) warnings.push({ row: rowNo, message: `Domain "${rawDomain}" is not one of ${DOMAINS.join(", ")}; set to ${defaultDomain}.` });
    }
    const role = (f: "owner" | "steward") => {
      const v = at(r, f);
      const id = matchRole(m, v);
      if (v && !id) {
        warnings.push({ row: rowNo, message: `${f === "owner" ? "Owner" : "Steward"} "${v}" matches no role or named person; left empty unless you create the missing roles.` });
        const key = norm(v);
        const nr = unmatched.get(key) ?? { name: v.slice(0, 80), rows: [], domains: [] };
        nr.rows.push(rowNo);
        nr.domains.push(domain!);
        unmatched.set(key, nr);
        pending.push({ index: items.length, field: f === "owner" ? "ownerRoleId" : "stewardRoleId", key });
      }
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
      const cdeIds: string[] = [];
      for (const el of list(at(r, "elements"))) {
        const c = m.cdes.find((x) => norm(x.name) === norm(el));
        if (!c) warnings.push({ row: rowNo, message: `Data element "${el}" is not in the model, so it is not linked. Import the critical data elements first, then the terms.` });
        else if (!cdeIds.includes(c.id)) cdeIds.push(c.id);
      }
      items.push({
        id: newId("t"), name, definition, domain, status, ownerRoleId, stewardRoleId, cdeIds, synonyms: list(at(r, "synonyms")), classification,
        updated: today, reviewDue: reviewDueFor(at(r, "reviewDue"), status, now, (msg) => warnings.push({ row: rowNo, message: msg })), history: [{ at: now.toISOString(), status, note: "Imported from a spreadsheet" }],
      } satisfies GlossaryTerm);
    } else {
      items.push({
        id: newId("cde"), name, domain, ownerRoleId, stewardRoleId, regulatoryReports: list(at(r, "reports")), lineageCoverage: 0, certified: yes(at(r, "certified")),
      } satisfies DataElement);
    }
  });
  const newRoles = [...unmatched.entries()]
    .map(([key, v]) => ({ key, name: v.name, rows: [...new Set(v.rows)], domain: mostCommon(v.domains) }))
    .sort((a, b) => b.rows.length - a.rows.length || a.name.localeCompare(b.name));
  return { kind, items, skipped, warnings, columns, newRoles, pending, updates, unchanged } as AnyPreview;
}

const isoOnly = (raw: string): string | null => {
  const v = raw.trim();
  const iso = /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : (/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(v)?.slice(1).reverse().map((x) => x.padStart(2, "0")).join("-") ?? "");
  return iso && !Number.isNaN(Date.parse(iso)) ? iso : null;
};

/**
 * What a row would change on the record with the same name. Only columns the sheet has, with a value in the cell, count:
 * an empty cell never clears a field, and a value that cannot be read (unknown owner, status, data element) keeps the old one.
 */
function planUpdate(m: ModelState, kind: SheetKind, ex: GlossaryTerm | DataElement, get: (f: Field) => string, rowNo: number, warn: (msg: string) => void, now: Date): UpdatePlan {
  const patch: Record<string, unknown> = {};
  const changes: FieldChange[] = [];
  const cur = ex as unknown as Record<string, unknown>;
  const set = (column: string, key: string, value: unknown) => {
    if (sameValue(cur[key], value)) return;
    patch[key] = value;
    changes.push({ column, from: describeValue(m, cur[key]), to: describeValue(m, value) });
  };
  const kept = (what: string, v: string) => warn(`${what} "${v}" was not recognised, so the existing value is kept.`);
  const domain = get("domain");
  if (domain) { const d = toDomain(domain); if (d) set("Domain", "domain", d); else kept("Domain", domain); }
  for (const [f, key, label] of [["owner", "ownerRoleId", "Owner"], ["steward", "stewardRoleId", "Steward"]] as const) {
    const v = get(f);
    if (!v) continue;
    const id = matchRole(m, v);
    if (id) set(label, key, id); else kept(label, v);
  }
  if (kind === "terms") {
    const t = ex as GlossaryTerm;
    const def = get("definition");
    if (def) set("Definition", "definition", def);
    const st = get("status");
    if (st) {
      const hit = TERM_STATUSES.find((x) => x.toLowerCase() === st.toLowerCase());
      if (!hit) kept("Status", st);
      else if (hit === "Approved" && !(def || t.definition)) warn(`"${t.name}" cannot be Approved without a definition, so the existing status is kept.`);
      else if (hit !== t.status) { set("Status", "status", hit); patch["updated"] = now.toISOString().slice(0, 10); }
    }
    const cls = get("classification");
    if (cls) { const c = CLASSIFICATIONS.find((x) => x.toLowerCase() === cls.toLowerCase()); if (c) set("Classification", "classification", c); else kept("Classification", cls); }
    const syn = list(get("synonyms"));
    if (syn.length) set("Synonyms", "synonyms", syn);
    const due = get("reviewDue");
    if (due) { const iso = isoOnly(due); if (iso) set("Review due", "reviewDue", iso); else kept("Review date", due); }
    const els = list(get("elements"));
    if (els.length) {
      const ids: string[] = []; let bad = false;
      for (const el of els) { const c = m.cdes.find((x) => norm(x.name) === norm(el)); if (!c) { bad = true; kept("Data element", el); } else if (!ids.includes(c.id)) ids.push(c.id); }
      if (!bad) set("Data elements", "cdeIds", ids);
    }
    if (patch["status"] !== undefined || (changes.length && patch["updated"] === undefined)) patch["updated"] = now.toISOString().slice(0, 10);
  } else {
    const cert = get("certified");
    if (cert) set("Certified", "certified", yes(cert));
    const reps = list(get("reports"));
    if (reps.length) set("Reports", "regulatoryReports", reps);
  }
  return { id: ex.id, name: ex.name, row: rowNo, changes, patch };
}

function mostCommon<T>(xs: T[]): T {
  const n = new Map<T, number>();
  for (const x of xs) n.set(x, (n.get(x) ?? 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1])[0]![0];
}

/**
 * Create a role for each owner or steward name that matched nothing. The role is named as in the sheet,
 * has no person yet (a starter role to fill, not a vacancy) and sits with the data owners when that body exists.
 */
export function createMissingRoles(m: ModelState, p: AnyPreview): Map<string, string> {
  const ids = new Map<string, string>();
  const bodyId = m.bodies.find((b) => b.id === "b-owners")?.id ?? m.bodies[0]?.id ?? "";
  for (const nr of p.newRoles) {
    const key = nr.key;
    const existing = matchRole(m, nr.name);
    if (existing) { ids.set(key, existing); continue; }
    const role: Role = { id: newId("r"), name: nr.name, bodyId, holder: null, capacity: 0, template: true, domain: nr.domain };
    m.roles.push(role);
    ids.set(key, role.id);
  }
  return ids;
}

/**
 * Next review date for an imported term: the sheet's date when it has a valid one; otherwise an Approved term is
 * due in a year (as when a term is approved in the Catalogue) and any other status is due today.
 */
export function reviewDueFor(raw: string, status: TermStatus, now: Date, warn: (msg: string) => void): string {
  const v = raw.trim();
  if (v) {
    const iso = /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : (/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(v)?.slice(1).reverse().map((x) => x.padStart(2, "0")).join("-") ?? "");
    if (iso && !Number.isNaN(Date.parse(iso))) return iso;
    warn(`Review date "${v}" is not a date (use YYYY-MM-DD or DD.MM.YYYY); default used.`);
  }
  const today = now.toISOString().slice(0, 10);
  return status === "Approved" ? new Date(now.getTime() + 365 * 86_400_000).toISOString().slice(0, 10) : today;
}

/** Add the previewed items to the model (call inside the store's edit). */
export function applySheet(m: ModelState, p: AnyPreview, opts: { createRoles?: boolean; update?: boolean } = {}): { added: number; roles: number; updated: number } {
  const items = structuredClone(p.items) as (GlossaryTerm | DataElement)[];
  let roles = 0;
  if (opts.createRoles && p.newRoles.length) {
    const before = m.roles.length;
    const ids = createMissingRoles(m, p);
    roles = m.roles.length - before;
    for (const x of p.pending) {
      const id = ids.get(x.key);
      const it = items[x.index];
      if (id && it && !it[x.field]) it[x.field] = id;
    }
  }
  if (p.kind === "terms") m.terms.push(...(items as GlossaryTerm[]));
  else m.cdes.push(...(items as DataElement[]));
  let updated = 0;
  if (opts.update) {
    for (const u of p.updates) {
      const rec = (p.kind === "terms" ? m.terms : m.cdes).find((x) => x.id === u.id) as (GlossaryTerm | DataElement) | undefined;
      if (!rec || !u.changes.length) continue;
      Object.assign(rec, structuredClone(u.patch));
      if (p.kind === "terms" && u.patch["status"]) (rec as GlossaryTerm).history.push({ at: new Date().toISOString(), status: (rec as GlossaryTerm).status, note: "Updated from a spreadsheet" });
      updated++;
    }
  }
  return { added: items.length, roles, updated };
}

export const TEMPLATES: Record<SheetKind, string> = {
  terms: "Name,Definition,Domain,Owner,Steward,Status,Synonyms,Classification,Review due,Data elements\nActive customer,A customer with at least one invoiced order in the last 12 months.,Sales,Sales Data Owner,,Draft,Active account,Internal,,\n",
  cdes: "Name,Domain,Owner,Steward,Certified,Reports\nSupplier Lead Time,Supply Chain,Supply Chain Data Owner,,no,Supplier scorecard\n",
};

/**
 * A filled-in example for each kind, made of a manufacturer's usual terms and critical data. Owners use the starter role names,
 * so on a new model every row matches. Import the data elements first: the terms point at them by name.
 */
export const SAMPLES: Record<SheetKind, string> = {
  cdes: [
    "Name,Domain,Owner,Steward,Certified,Reports",
    "Customer Account Number,Sales,Data Owner — Sales,Data Steward — Sales,yes,Customer statements",
    "Net Revenue,Finance,Data Owner — Finance,Data Steward — Finance,yes,Board pack; Monthly close",
    "Unit Price,Sales,Data Owner — Sales,Data Steward — Sales,no,Price list",
    "Material Number,Operations,Data Owner — Operations,Data Steward — Operations,yes,Stock report",
    "Supplier Lead Time,Operations,Data Owner — Operations,,no,Supplier scorecard",
    "Delivery Country,Sales,Data Owner — Sales,Data Steward — Sales,no,Shipping documents",
    "Employee Cost Centre,HR,Data Owner — HR,Data Steward — HR,no,Headcount report",
    "Invoice Amount,Finance,Data Owner — Finance,Data Steward — Finance,yes,Monthly close",
  ].join("\n") + "\n",
  terms: [
    "Name,Definition,Domain,Owner,Steward,Status,Synonyms,Classification,Review due,Data elements",
    "Active customer,A customer with at least one invoiced order in the last 12 months.,Sales,Data Owner — Sales,Data Steward — Sales,Approved,Live account,Internal,,Customer Account Number",
    "Net revenue,Invoiced sales after discounts and returns and before tax.,Finance,Data Owner — Finance,Data Steward — Finance,Approved,Net sales,Internal,,Net Revenue; Invoice Amount",
    "On-time delivery,Share of order lines delivered on or before the confirmed date.,Operations,Data Owner — Operations,Data Steward — Operations,In review,OTD,Internal,,Delivery Country",
    "Supplier lead time,Calendar days from purchase order to goods received.,Operations,Data Owner — Operations,,Draft,,Internal,,Supplier Lead Time",
    "Unit price,List price per sales unit in the order currency.,Sales,Data Owner — Sales,Data Steward — Sales,Draft,List price,Internal,,Unit Price",
    "Material,\"A raw material, part or finished good with its own number.\",Operations,Data Owner — Operations,Data Steward — Operations,In review,Item; Part,Internal,,Material Number",
  ].join("\n") + "\n",
};
