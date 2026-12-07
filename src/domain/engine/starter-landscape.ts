import type { Domain, ModelState, SystemKind } from "../types";
import { newId } from "./ids";
import { newSystem } from "./estate";
import { newMasterEntity } from "./registers";

/** Placeholders for the systems and master data nearly every manufacturer starts from. All of it is editable; nothing is guessed about the company. */
const SYSTEMS: { key: string; name: string; kind: SystemKind; match: RegExp }[] = [
  { key: "erp", name: "ERP", kind: "erp", match: /\berp\b/i },
  { key: "mes", name: "MES (production)", kind: "custom", match: /\bmes\b|manufacturing execution/i },
  { key: "plm", name: "PLM (product data)", kind: "custom", match: /\bplm\b|product lifecycle/i },
  { key: "wms", name: "WMS (warehouse)", kind: "wms", match: /\bwms\b|warehouse/i },
];
const MASTER: { name: string; domain: Domain; record: string }[] = [
  { name: "Material", domain: "Supply Chain", record: "erp" },
  { name: "Supplier", domain: "Supply Chain", record: "erp" },
  { name: "Customer", domain: "Customer", record: "erp" },
  { name: "Bill of materials", domain: "Operations", record: "plm" },
  { name: "Order", domain: "Sales", record: "erp" },
];

const has = (names: string[], re: RegExp) => names.some((n) => re.test(n));

/** What the starter would add right now: the systems and master entities not already in the model. */
export function starterLandscapeGaps(m: ModelState): { systems: string[]; master: string[] } {
  const sysNames = (m.systems ?? []).map((s) => `${s.name} ${s.tech} ${s.kind === "erp" ? "ERP" : s.kind === "wms" ? "WMS" : ""}`);
  const masterNames = (m.masterEntities ?? []).map((e) => e.name.toLowerCase());
  return {
    systems: SYSTEMS.filter((s) => !has(sysNames, s.match)).map((s) => s.name),
    master: MASTER.filter((e) => !masterNames.some((n) => n === e.name.toLowerCase() || (e.name === "Bill of materials" && /\bbom\b|bill of materials/.test(n)))).map((e) => e.name),
  };
}

/** Add the missing placeholders in place. Safe to run twice: it adds only what is missing. Returns what it added. */
export function applyStarterLandscape(m: ModelState): { systems: number; master: number } {
  const gaps = starterLandscapeGaps(m);
  const ids = new Map<string, string>();
  for (const s of SYSTEMS) {
    if (!gaps.systems.includes(s.name)) { const hit = m.systems.find((x) => s.match.test(`${x.name} ${x.tech}`) || (s.kind !== "custom" && x.kind === s.kind)); if (hit) ids.set(s.key, hit.id); continue; }
    const sys = { ...newSystem(), id: newId("sys"), name: s.name, kind: s.kind };
    m.systems.push(sys);
    ids.set(s.key, sys.id);
  }
  m.masterEntities = m.masterEntities ?? [];
  let master = 0;
  for (const e of MASTER) {
    if (!gaps.master.includes(e.name)) continue;
    m.masterEntities.push({ ...newMasterEntity(), name: e.name, domain: e.domain, systemOfRecordId: ids.get(e.record) ?? null });
    master++;
  }
  return { systems: gaps.systems.length, master };
}
