import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SCHEMA_VERSION, createBlankModel, createSeed, upgradeModel } from "../domain/seed";
import { buildNordvik } from "../domain/examples/nordvik";
import { findWeaknesses } from "../domain/engine/validation";
import { flowLineage, syncLineage, withSyncedLineage } from "../domain/engine/lineage";
import { contractGaps, emptyContract, criticalFlows, disposalOverdue, failingCdesOf, lifecycleWeaknesses, recertificationOverdue } from "../domain/engine/registers";
import { registerSummary } from "../domain/engine/register-gaps";
import { buildReport } from "../domain/engine/report";
import { buildBlueprint } from "../domain/engine/blueprint";
import { aiSourceOwnerHint, domainForSource } from "../domain/engine/ai-owner-hint";
import { useGov } from "../store/model";
import type { ModelState, RetentionRule } from "../domain/types";

const src = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const LIFE = ["Retention", "Certified reports", "Data contracts"];

describe("lineage worked out from the documented flows", () => {
  const m = createSeed();
  it("every CDE carried by a flow takes its coverage from the flows", () => {
    const carried = m.cdes.filter((c) => m.flows.some((f) => f.cdeIds.includes(c.id)));
    expect(carried.length).toBeGreaterThan(0);
    for (const c of carried) {
      expect(c.lineageSource, c.id).toBe("flows");
      expect(c.lineageCoverage, c.id).toBe(flowLineage(m, c.id)!.coverage);
    }
  });
  it("scores 60 for a traced source-to-report chain plus 40 x reconciled hops", () => {
    const t = createSeed();
    const src0 = t.systems.find((s) => s.layer === "Source")!;
    const out = t.systems.find((s) => s.layer === "Consumption")!;
    t.cdes[0]!.id = "cde-test";
    t.flows = [{ ...t.flows[0]!, id: "fx1", from: src0.id, to: out.id, cdeIds: ["cde-test"], controlled: true }, { ...t.flows[0]!, id: "fx2", from: out.id, to: src0.id, cdeIds: ["cde-test"], controlled: false }];
    expect(flowLineage(t, "cde-test")).toMatchObject({ coverage: 80, hops: 2, controlled: 1, endToEnd: true });
    t.flows = [{ ...t.flows[0]!, from: out.id, to: src0.id, controlled: false }];
    expect(flowLineage(t, "cde-test")).toMatchObject({ coverage: 30, endToEnd: false });
  });
  it("removing the last flow puts the CDE back on its estimate", () => {
    const t = createSeed();
    const c = t.cdes.find((x) => x.lineageSource === "flows")!;
    t.flows = t.flows.map((f) => ({ ...f, cdeIds: f.cdeIds.filter((id) => id !== c.id) }));
    syncLineage(t);
    expect(t.cdes.find((x) => x.id === c.id)!.lineageSource).toBe("estimate");
  });
  it("an edit through the store re-syncs lineage; an up-to-date model is returned untouched", () => {
    useGov.getState().importModel(createSeed());
    const f = useGov.getState().model.flows.find((x) => x.cdeIds.length)!;
    const cdeId = f.cdeIds[0]!;
    useGov.getState().edit((mm) => { mm.flows.forEach((x) => { x.controlled = true; }); });
    const after = useGov.getState().model;
    expect(after.cdes.find((c) => c.id === cdeId)!.lineageCoverage).toBe(flowLineage(after, cdeId)!.coverage);
    expect(withSyncedLineage(after)).toBe(after);
  });
});

describe("retention, certified reports and data contracts", () => {
  const m = createSeed();
  const now = Date.now();
  it("the demo seeds six retention rules, nine reports and contracts on the flows", () => {
    expect(m.retentionRules).toHaveLength(6);
    expect(m.reports).toHaveLength(9);
    expect(m.flows.filter((f) => f.contract?.status === "agreed").length).toBeGreaterThan(0);
  });
  it("finds the planted retention gaps; batch records are a normal archive with evidence, and legal hold is left alone", () => {
    const rr = (id: string) => m.retentionRules!.find((r) => r.id === id)!;
    expect(disposalOverdue(rr("rr-marketing"), now)).toBe(true);
    expect(disposalOverdue(rr("rr-batch"), now)).toBe(false);
    const ws = lifecycleWeaknesses(m, now).filter((w) => w.category === "Retention");
    expect(ws.map((w) => w.title)).toEqual(['No evidenced disposal for "Campaign and segmentation data"']);
    const hold: RetentionRule = { ...rr("rr-marketing"), legalHold: true };
    expect(disposalOverdue(hold, now)).toBe(false);
  });
  it("flags an expired certificate and a certified report built on red data", () => {
    const reps = m.reports!;
    expect(reps.some((r) => recertificationOverdue(r, now))).toBe(false);
    const lapsed = structuredClone(reps[0]!);
    lapsed.recertifyDue = "2020-01-01";
    expect(recertificationOverdue(lapsed, now)).toBe(true);
    expect(reps.some((r) => r.status === "certified" && failingCdesOf(m, r).length > 0)).toBe(true);
    const titles = lifecycleWeaknesses(m, now).filter((w) => w.category === "Certified reports").map((w) => w.title).join(" | ");
    expect(titles).toMatch(/below its quality minimum/);
  });
  it("counts flows of critical data without an agreed contract in one finding", () => {
    const ws = lifecycleWeaknesses(m, now).filter((w) => w.category === "Data contracts");
    expect(ws.some((w) => /of \d+ flows carrying critical data/.test(w.title))).toBe(true);
    expect(criticalFlows(m).length).toBeGreaterThan(0);
    expect(contractGaps(undefined)).toEqual([]);
    expect(contractGaps({ ...emptyContract(), status: "agreed" })).toEqual(["producer owner", "consumer owner", "schema", "freshness", "quality rules", "change notice"]);
  });
  it("the Nordvik example is clean on all three", () => {
    const n = buildNordvik(createBlankModel());
    expect(findWeaknesses(n).filter((w) => LIFE.includes(w.category))).toEqual([]);
    expect(n.flows.every((f) => f.contract?.status === "agreed")).toBe(true);
  });
  it("a blank model starts empty and raises nothing", () => {
    const b = createBlankModel();
    expect(b.retentionRules).toEqual([]);
    expect(b.reports).toEqual([]);
    expect(lifecycleWeaknesses(b, now)).toEqual([]);
  });
  it("a saved demo picks up retention, reports and contracts; an own model does not", () => {
    const strip = (x: ModelState) => {
      const { retentionRules: _r, reports: _p, ...rest } = x;
      return { ...rest, flows: rest.flows.map(({ contract: _c, ...f }) => f), schemaVersion: SCHEMA_VERSION } as ModelState;
    };
    const up = upgradeModel(strip(createSeed()));
    expect(up.retentionRules).toHaveLength(6);
    expect(up.reports).toHaveLength(9);
    expect(up.flows.some((f) => f.contract)).toBe(true);
    const own = upgradeModel({ ...strip(createSeed()), kind: "own" } as ModelState);
    expect(own.retentionRules).toBeUndefined();
    expect(own.reports).toBeUndefined();
  });
});

describe("registers in the steering report and the blueprint", () => {
  const m = createSeed();
  it("the report lists every register with entries and gaps", () => {
    const r = buildReport(m);
    expect(r.registers.map((x) => x.register)).toEqual(["Master data", "Reference code lists", "Processing records (GDPR Art. 30)", "Retention schedule", "Certified reports", "Traceability", "Documents", "Data contracts", "Policy exceptions", "NIS2 incidents", "NIS2 systems and suppliers"]);
    expect(r.registers.find((x) => x.register === "Retention schedule")!.entries).toBe(6);
    expect(r.registers.reduce((a, x) => a + x.openGaps, 0)).toBeGreaterThan(0);
    expect(src("src/routes/report.tsx")).toContain('title="Registers"');
  });
  it("the Nordvik report shows no gaps in retention, reports or contracts", () => {
    const rows = registerSummary(buildNordvik(createBlankModel()));
    for (const name of ["Retention schedule", "Certified reports", "Data contracts"]) expect(rows.find((x) => x.register === name)!.openGaps, name).toBe(0);
  });
  it("the blueprint has a registers section before open risks, with every register table", () => {
    const bp = buildBlueprint(m);
    const ids = bp.sections.map((s) => s.id);
    expect(ids.indexOf("registers")).toBe(ids.indexOf("risks") - 1);
    const md = bp.sections.find((s) => s.id === "registers")!.md;
    for (const h of ["### Master data", "### Reference code lists", "### Records of processing", "### Retention schedule", "### Certified reports", "### Data contracts", "### Lineage of critical data"]) expect(md).toContain(h);
    expect(bp.sections.find((s) => s.id === "risks")!.title.startsWith("17.")).toBe(true);
  });
  it("export mapping covers retention, certified reports and data contracts", () => {
    const s = src("src/routes/export.tsx");
    for (const e of ["Retention schedule", "Certified reports", "Data contracts on flows"]) expect(s).toContain(`entity: "${e}"`);
  });
});

describe("AI data source owner hint", () => {
  it("reads the domain from the source name", () => {
    expect(domainForSource("Employee records")).toBe("HR");
    expect(domainForSource("Customer complaints")).toBe("Customer");
    expect(domainForSource("Supplier contracts")).toBe("Supply Chain");
    expect(domainForSource("Meeting recordings")).toBeUndefined();
  });
  it("in the demo, Employee records owned by the governance office asks for an HR owner", () => {
    const m = createSeed();
    const air = m.aiRules.find((a) => a.id === "air-hr")!;
    const h = aiSourceOwnerHint(m, air.source, air.systemId ?? null, air.ownerRoleId)!;
    expect(h.domain).toBe("HR");
    expect(h.suggest).toBeUndefined();
    expect(h.message).toContain("Add one under Roles");
  });
  it("suggests the named domain owner and goes quiet once that owner is chosen", () => {
    const m = createSeed();
    const h = aiSourceOwnerHint(m, "Customer complaints", null, "r-hodg")!;
    expect(h.suggest?.id).toBe("r-cust-owner");
    expect(aiSourceOwnerHint(m, "Customer complaints", null, "r-cust-owner")).toBeUndefined();
  });
  it("the AI rules dialog shows it under the Owner field", () => {
    expect(src("src/routes/ai-rules.tsx")).toContain("<OwnerHintLine");
  });
});

describe("quick wins", () => {
  it("the charting library is loaded lazily by the radar", () => {
    const s = src("src/components/gov/charts.tsx");
    expect(s).toContain('lazy(() => import("./radar-chart"))');
    expect(s).not.toContain('from "recharts"');
  });
});
