import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SCHEMA_VERSION, createBlankModel, createSeed, upgradeModel } from "../domain/seed";
import { buildNordvik } from "../domain/examples/nordvik";
import { dqAvgResolutionDays, dqSlaClosurePct, issueClosedAt, kpiCurrent } from "../domain/engine/metrics";
import { findWeaknesses } from "../domain/engine/validation";
import { codeListOverdue, dropFromRegisters, personalDataSystemsWithoutRecord, registerWeaknesses } from "../domain/engine/registers";
import { ruleBreaches } from "../domain/engine/dq";
import { featureForPath } from "../lib/cloud/plans";
import { PAGE_GUIDE } from "../domain/guide";
import type { ModelState } from "../domain/types";

const src = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
const REG = ["Master data", "Reference data", "Personal data"];

describe("master and reference data in the Halvard demo", () => {
  const m = createSeed();
  it("has master entities, code lists and processing records that point at real systems, roles and CDEs", () => {
    expect(m.masterEntities?.map((e) => e.name)).toEqual(["Customer", "Supplier", "Material / SKU", "Plant and work centre", "Legal entity"]);
    expect(m.codeLists?.map((c) => c.standard)).toEqual(["ISO 4217", "ISO 3166-1 alpha-2", "UN/ECE Recommendation 20", "Incoterms 2020", "Internal", "Internal"]);
    expect(m.processingActivities).toHaveLength(4);
    const sys = (id: string | null | undefined) => m.systems.some((s) => s.id === id);
    const role = (id: string | null) => m.roles.some((r) => r.id === id);
    const cde = (id: string) => m.cdes.some((c) => c.id === id);
    for (const e of m.masterEntities!) {
      expect(sys(e.systemOfRecordId), e.id).toBe(true);
      expect(role(e.ownerRoleId) && role(e.stewardRoleId), e.id).toBe(true);
      expect(e.cdeIds.every(cde) && e.consumerSystemIds.every(sys), e.id).toBe(true);
    }
    for (const c of m.codeLists!) expect(role(c.ownerRoleId) && sys(c.systemId) && c.cdeIds.every(cde), c.id).toBe(true);
    for (const a of m.processingActivities!) expect(role(a.ownerRoleId) && a.systemIds.every(sys), a.id).toBe(true);
  });
  it("adds manufacturing CDEs owned by the Operations Data Owner", () => {
    const ops = m.roles.find((r) => r.id === "r-ops-owner")!;
    expect(ops).toMatchObject({ name: "Operations Data Owner", bodyId: "b-owners", domain: "Operations" });
    expect(ops.holder).toBeTruthy();
    for (const id of ["cde-material", "cde-bom", "cde-plant", "cde-batch", "cde-yield"])
      expect(m.cdes.find((c) => c.id === id), id).toMatchObject({ domain: "Operations", ownerRoleId: "r-ops-owner", stewardRoleId: "r-sc-steward" });
  });
  it("no business CDE is owned by the Head of Data Governance; the Operations Data Owner covers the vacant Supply Chain post", () => {
    for (const id of ["cde-po", "cde-safety", "cde-contract-end"]) expect(m.cdes.find((c) => c.id === id)!.ownerRoleId).toBe("r-ops-owner");
    expect(m.cdes.filter((c) => c.ownerRoleId === "r-hodg").map((c) => c.id)).toEqual([]);
  });
  it("reports the deliberate gaps and nothing else from the registers", () => {
    const titles = registerWeaknesses(m).map((w) => w.title).sort();
    expect(titles).toEqual([
      '"Analytics lake" holds personal data but no processing record lists it',
      'Code list "Units of measure" is past its review date',
      'Master entity "Supplier" has no named owner',
    ]);
    expect(codeListOverdue(m.codeLists!.find((c) => c.id === "cl-uom")!)).toBe(true);
    expect(codeListOverdue(m.codeLists!.find((c) => c.id === "cl-currency")!)).toBe(false);
  });
});

describe("validation checks for personal data and NIS2", () => {
  it("flags a personal-data system that no processing record lists, until a record lists it", () => {
    const m = createSeed();
    expect(personalDataSystemsWithoutRecord(m).map((s) => s.id)).toEqual(["s-lake"]);
    const w = findWeaknesses(m).find((x) => x.title.includes('"Analytics lake" holds personal data'))!;
    expect(w).toMatchObject({ severity: "high", category: "Personal data", link: { to: "/registers", tab: "processing" } });
    m.processingActivities![2]!.systemIds.push("s-lake");
    expect(personalDataSystemsWithoutRecord(m)).toEqual([]);
  });
  it("an own model with personal-data systems and no records is flagged too", () => {
    const m = createBlankModel();
    m.systems = [{ ...createSeed().systems[0]!, personalData: true }];
    delete m.processingActivities;
    expect(registerWeaknesses(m).some((w) => w.category === "Personal data")).toBe(true);
  });
  it("raises custodian and recovery gaps to high for systems that may be in NIS2 scope, whatever the classification", () => {
    const m = createSeed();
    const wms = m.systems.find((s) => s.id === "s-wms")!;
    expect(wms.nis2Status).toBe("may-be-in-scope");
    // The demo's warehouse system is looked after; take its custodian away to see the check.
    wms.custodianRoleId = null;
    wms.recoveryTested = false;
    const ws = findWeaknesses(m).filter((w) => w.title.includes('"Warehouse management"'));
    expect(ws.map((w) => w.severity)).toEqual(["high", "high"]);
    expect(ws[0]!.evidence).toMatch(/NIS2.*Article 21/);
    wms.nis2Status = "out-of-scope";
    wms.classification = "Internal";
    const after = findWeaknesses(m).filter((w) => w.title.includes('"Warehouse management"'));
    expect(after.map((w) => w.title)).toEqual(['System "Warehouse management" has no custodian']);
    expect(after[0]!.severity).toBe("medium");
  });
  it("flags incomplete processing records and missing master data basics", () => {
    const m = createSeed();
    const a = m.processingActivities![0]!;
    a.lawfulBasis = "not-set";
    a.retention = "";
    const e = m.masterEntities![0]!;
    e.systemOfRecordId = null;
    e.matchRule = "";
    const t = registerWeaknesses(m).map((w) => `${w.severity}|${w.title}`);
    expect(t).toContain(`high|Processing record "${a.name}" is incomplete`);
    expect(t).toContain('high|Master entity "Customer" has no system of record');
    expect(t).toContain('medium|Master entity "Customer" has no match rule');
  });
  it("dropping a system or CDE clears it from every register", () => {
    const m = createSeed();
    dropFromRegisters(m, { systemId: "s-erp", cdeId: "cde-leadtime" });
    expect(m.masterEntities!.some((e) => e.systemOfRecordId === "s-erp" || e.consumerSystemIds.includes("s-erp") || e.cdeIds.includes("cde-leadtime"))).toBe(false);
    expect(m.codeLists!.some((c) => c.systemId === "s-erp" || c.cdeIds.includes("cde-leadtime"))).toBe(false);
    expect(m.processingActivities!.some((a) => a.systemIds.includes("s-erp"))).toBe(false);
  });
});

describe("KPIs computed from the issue log", () => {
  const m = createSeed();
  it("closure within SLA and average resolution come from the closed issues", () => {
    const closed = m.dqIssues.filter((i) => issueClosedAt(i));
    expect(closed.length).toBeGreaterThan(10);
    const onTime = closed.filter((i) => Date.parse(issueClosedAt(i)!) <= Date.parse(i.slaDue)).length;
    expect(onTime).toBeLessThan(closed.length);
    expect(dqSlaClosurePct(m)).toBe(Math.round((onTime / closed.length) * 100));
    const k3 = m.kpis.find((k) => k.id === "k3")!;
    const k5 = m.kpis.find((k) => k.id === "k5")!;
    expect(k3.metric).toBe("dq_sla_closure");
    expect(k5.metric).toBe("dq_avg_resolution");
    expect(kpiCurrent(m, k3)).toBe(dqSlaClosurePct(m));
    expect(kpiCurrent(m, k5)).toBe(dqAvgResolutionDays(m));
  });
  it("falls back to the stored value when nothing is closed yet", () => {
    const x = createSeed();
    x.dqIssues = [];
    const k3 = x.kpis.find((k) => k.id === "k3")!;
    expect(dqSlaClosurePct(x)).toBeUndefined();
    expect(kpiCurrent(x, k3)).toBe(k3.current);
  });
  it("every live KPI's trend ends at today's value", () => {
    for (const k of m.kpis.filter((x) => x.metric)) expect(k.history.at(-1), k.id).toBe(kpiCurrent(m, k));
  });
});

describe("rules behind the open critical issues", () => {
  const m = createSeed();
  it("DQ-1041 and DQ-1050 each point at a business rule on their CDE that is breaching", () => {
    for (const [issue, rule, cde] of [["DQ-1041", "price_populated", "cde-price"], ["DQ-1050", "leadtime_unit_valid", "cde-leadtime"]] as const) {
      const i = m.dqIssues.find((x) => x.id === issue)!;
      expect(i.ruleIds).toEqual([rule]);
      const r = m.dqRules.find((x) => x.id === rule)!;
      expect(r.links.map((l) => l.cdeId)).toEqual([cde]);
      expect(r.ownerRoleId).toBeTruthy();
      expect(m.dqRules.some((t) => t.implementsRuleId === rule)).toBe(true);
      expect(ruleBreaches(m).some((b) => b.rule.id === rule)).toBe(true);
    }
  });
});

describe("empty model and the completed example", () => {
  it("the empty model carries no demo processes", () => {
    const b = createBlankModel();
    expect(b.processes).toEqual([]);
    expect(b.masterEntities).toEqual([]);
    expect(b.codeLists).toEqual([]);
    expect(b.processingActivities).toEqual([]);
  });
  it("the Nordvik example brings its own processes, each with one accountable role, and clean registers", () => {
    const n = buildNordvik(createBlankModel());
    expect(n.processes.length).toBe(11);
    for (const p of n.processes) expect(Object.values(n.raci[p.id] ?? {}).filter((v) => v === "A"), p.id).toHaveLength(1);
    expect(findWeaknesses(n).filter((w) => REG.includes(w.category))).toEqual([]);
  });
});

describe("saved models pick up the new content", () => {
  const strip = (m: ModelState) => {
    const { masterEntities: _a, codeLists: _b, processingActivities: _c, ...rest } = m;
    return { ...rest, roles: rest.roles.filter((r) => r.id !== "r-ops-owner"), cdes: rest.cdes.filter((c) => !["cde-material", "cde-bom", "cde-plant", "cde-batch", "cde-yield"].includes(c.id)), kpis: rest.kpis.map((k) => (k.id === "k3" || k.id === "k5" ? (({ metric: _m, ...x }) => x)(k) : k)), schemaVersion: SCHEMA_VERSION } as ModelState;
  };
  it("a saved demo gets the registers, the new role and CDEs, and live k3 / k5", () => {
    const up = upgradeModel(strip(createSeed()));
    expect(up.masterEntities).toHaveLength(5);
    expect(up.codeLists).toHaveLength(6);
    expect(up.processingActivities).toHaveLength(4);
    expect(up.roles.some((r) => r.id === "r-ops-owner")).toBe(true);
    expect(up.cdes.some((c) => c.id === "cde-yield")).toBe(true);
    expect(up.kpis.find((k) => k.id === "k3")!.metric).toBe("dq_sla_closure");
  });
  it("a KPI the person renamed stays manual", () => {
    const old = strip(createSeed());
    old.kpis = old.kpis.map((k) => (k.id === "k5" ? { ...k, name: "Our resolution time" } : k));
    expect(upgradeModel(old).kpis.find((k) => k.id === "k5")!.metric).toBeUndefined();
  });
  it("an own model never receives demo registers", () => {
    const own = { ...strip(createSeed()), kind: "own" } as ModelState;
    const up = upgradeModel(own);
    expect(up.masterEntities).toBeUndefined();
    expect(up.roles.some((r) => r.id === "r-ops-owner")).toBe(false);
  });
});

describe("the registers page is wired in", () => {
  it("has a route, a nav entry, a page guide, a plan gate and export rows", () => {
    expect(src("routes/registers.tsx")).toContain('createFileRoute("/registers")');
    expect(src("components/gov/AppShell.tsx")).toContain('to: "/registers"');
    expect(PAGE_GUIDE["/registers"]).toBeTruthy();
    expect(featureForPath("/registers")).toBe("operating-model");
    expect(src("routes/export.tsx")).toContain("Processing records (GDPR Art. 30)");
    expect(src("routeTree.gen.ts")).toContain("/registers");
  });
});
