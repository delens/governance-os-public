import type { ModelState } from "../types";

export interface SearchHit {
  id: string;
  title: string;
  /** Where it lives, in plain words. */
  where: string;
  to: string;
  search?: Record<string, string>;
}
export interface SearchGroup { label: string; hits: SearchHit[]; total: number }

/** Every page a person can open, with a few words they might type for it. */
export const PAGE_HITS: readonly (SearchHit & { words: string })[] = [
  { id: "p-overview", title: "Start here", where: "Page", to: "/overview", words: "home progress next step overview" },
  { id: "p-assess", title: "Diagnose", where: "Page", to: "/assess", words: "assessment questions maturity score" },
  { id: "p-missions", title: "Missions", where: "Page", to: "/missions", words: "outcomes deliver checklist" },
  { id: "p-design", title: "Operating model", where: "Page", to: "/design", words: "roles bodies raci decision rights owners stewards" },
  { id: "p-configure", title: "Controls & KPIs", where: "Page", to: "/configure", words: "controls kpi measures" },
  { id: "p-catalog", title: "Catalogue & lineage", where: "Page", to: "/catalog", words: "glossary terms systems metadata lineage" },
  { id: "p-registers", title: "Registers", where: "Page", to: "/registers", words: "master data code lists processing retention reports contracts documents traceability recall change log" },
  { id: "p-quality", title: "Quality", where: "Page", to: "/dq-issues", words: "data quality issues rules scorecard sla cost kanban" },
  { id: "p-protect", title: "Responsible use", where: "Page", to: "/protect", words: "ai act risk bias policy" },
  { id: "p-ai", title: "AI data rules", where: "Page", to: "/ai-rules", words: "ai rules tools permission sensitivity" },
  { id: "p-change", title: "Adoption", where: "Page", to: "/change", words: "change communication training ethics" },
  { id: "p-roadmap", title: "Roadmap", where: "Page", to: "/roadmap", words: "plan phases timeline" },
  { id: "p-simulate", title: "Stress-test", where: "Page", to: "/simulate", words: "scenario simulation incident" },
  { id: "p-review", title: "Review", where: "Page", to: "/validate", words: "findings health check validation gaps" },
  { id: "p-blueprint", title: "Blueprint", where: "Page", to: "/implement", words: "policy charter document" },
  { id: "p-pack", title: "Committee pack", where: "Page", to: "/pack", words: "print committee pack health findings what changed who answers for what" },
  { id: "p-report", title: "Steering committee report", where: "Page", to: "/report", words: "board print summary" },
  { id: "p-import", title: "Import from a spreadsheet", where: "Page", to: "/import", words: "excel csv upload template" },
  { id: "p-export", title: "Export model", where: "Page", to: "/export", words: "json download backup file collibra purview openmetadata" },
  { id: "p-glossary", title: "Glossary", where: "Page", to: "/glossary", words: "help definitions" },
  { id: "p-about", title: "About Governance OS", where: "Page", to: "/about", words: "privacy help who" },
];

export const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
/** True when every word of the query appears somewhere in the given fields. Case and accents are ignored. An empty query matches everything. */
export function matchesQuery(query: string, ...fields: (string | null | undefined)[]): boolean {
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = norm(fields.filter(Boolean).join(" "));
  return words.every((w) => text.includes(w));
}
const has = (q: string, ...fields: (string | null | undefined)[]) => norm(fields.filter(Boolean).join(" ")).includes(q);

/** Searches pages and the main things in the model by name. Plain substring match, every word must appear. */
export function searchModel(m: ModelState, query: string, perGroup = 6): SearchGroup[] {
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const all = (...fields: (string | null | undefined)[]) => words.every((w) => has(w, ...fields));
  const groups: SearchGroup[] = [];
  const add = (label: string, hits: SearchHit[]) => { if (hits.length) groups.push({ label, hits: hits.slice(0, perGroup), total: hits.length }); };

  add("Pages", PAGE_HITS.filter((p) => all(p.title, p.words)).map(({ words: _w, ...h }) => h));
  add("Glossary terms", m.terms.filter((t) => all(t.name, t.synonyms.join(" "))).map((t) => ({ id: t.id, title: t.name, where: `Catalogue, glossary · ${t.status}`, to: "/catalog", search: { tab: "glossary", q: t.name } })));
  add("Critical data elements", m.cdes.filter((c) => all(c.name)).map((c) => ({ id: c.id, title: c.name, where: `Operating model, data element ownership · ${c.domain}`, to: "/design", search: { tab: "model", q: c.name } })));
  add("Systems", m.systems.filter((s) => all(s.name, s.tech)).map((s) => ({ id: s.id, title: s.name, where: `Catalogue, systems · ${s.layer}`, to: "/catalog", search: { tab: "systems", q: s.name } })));
  add("Roles and people", m.roles.filter((r) => all(r.name, r.holder)).map((r) => ({ id: r.id, title: r.holder ? `${r.name} · ${r.holder}` : r.name, where: "Operating model, roles", to: "/design", search: { tab: "roles", q: r.name } })));
  add("Governance processes", m.processes.filter((p) => all(p.name)).map((p) => ({ id: p.id, title: p.name, where: "Operating model, RACI", to: "/design", search: { tab: "raci", q: p.name } })));
  add("Data quality issues", m.dqIssues.filter((i) => all(i.title)).map((i) => ({ id: i.id, title: i.title, where: `Data quality · ${i.severity}, ${i.stage}`, to: "/dq-issues", search: { issue: i.id } })));
  const reg = (label: string, tab: string, rows: readonly { id: string }[], name: (x: never) => string) =>
    add(label, rows.filter((x) => all(name(x as never))).map((x) => ({ id: x.id, title: name(x as never), where: `Registers, ${label.toLowerCase()}`, to: "/registers", search: { tab, q: name(x as never) } })));
  reg("Master data", "master", m.masterEntities ?? [], (x: { name: string }) => x.name);
  reg("Code lists", "reference", m.codeLists ?? [], (x: { name: string }) => x.name);
  reg("Processing records", "processing", m.processingActivities ?? [], (x: { name: string }) => x.name);
  reg("Retention rules", "retention", m.retentionRules ?? [], (x: { recordClass: string }) => x.recordClass);
  reg("Certified reports", "reports", m.reports ?? [], (x: { name: string }) => x.name);
  reg("Documents", "documents", m.documents ?? [], (x: { title: string }) => x.title);
  reg("NIS2 incidents", "incidents", m.nis2Incidents ?? [], (x: { title: string }) => x.title);
  add("Data quality rules", m.dqRules.filter((r) => all(r.name)).map((r) => ({ id: r.id, title: r.name, where: `Controls & KPIs, quality rules · ${r.kind === "technical" ? "technical" : "business"}`, to: "/configure", search: { tab: "rules", q: r.name } })));
  const cfg = (label: string, tab: string, rows: readonly { id: string; name: string }[]) =>
    add(label, rows.filter((x) => all(x.name)).map((x) => ({ id: x.id, title: x.name, where: `Controls & KPIs, ${label.toLowerCase()}`, to: "/configure", search: { tab, q: x.name } })));
  cfg("Workflows", "workflows", m.workflows);
  cfg("Controls", "controls", m.controls);
  cfg("KPIs", "kpis", m.kpis);
  const sysName = (id: string) => m.systems.find((s) => s.id === id)?.name ?? id;
  add("Data flows and contracts", m.flows.filter((f) => all(sysName(f.from), sysName(f.to))).map((f) => ({ id: f.id, title: `${sysName(f.from)} → ${sysName(f.to)}`, where: `Registers, data contracts${f.contract && f.contract.status !== "none" ? "" : " (no contract yet)"}`, to: "/registers", search: { tab: "contracts", q: `${sysName(f.from)} ${sysName(f.to)}` } })));
  add("AI data rules", m.aiRules.filter((r) => all(r.source)).map((r) => ({ id: r.id, title: r.source, where: "AI data rules", to: "/ai-rules", search: { rule: r.id } })));
  return groups;
}
