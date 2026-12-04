import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createBlankModel, createSeed, upgradeModel } from "../domain/seed";
import { buildNordvikExample } from "../domain/examples/nordvik-trace";
import { findWeaknesses } from "../domain/engine/validation";
import { traceChain, traceChains, traceabilityWeaknesses } from "../domain/engine/traceability";
import { buildReport } from "../domain/engine/report";
import type { ModelState } from "../domain/types";

const src = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("batch and lot traceability", () => {
  it("the demo follows material and batch numbers from supplier to shipment", () => {
    const m = createSeed();
    const byName = Object.fromEntries(traceChains(m).map((t) => [t.cdeName, t]));
    const material = byName["Material Number (SKU)"]!;
    expect(material.status).toBe("ready");
    expect(material.paths[0]!.map((h) => h.to?.name)).toEqual(["Manufacturing execution (MES)", "Warehouse management", "Shipping and transport"]);
    const batch = byName["Batch / Lot Number"]!;
    expect(batch.status).toBe("at-risk");
    expect(batch.breaks).toEqual([{ kind: "end", systemId: "s-wms", systemName: "Warehouse management" }]);
    expect(batch.manualHops.map((h) => h.flow.id)).toEqual(["f13"]);
  });
  it("recall readiness raises one finding per chain at risk, naming the break and the manual hop", () => {
    const ws = traceabilityWeaknesses(createSeed());
    expect(ws).toHaveLength(1);
    expect(ws[0]).toMatchObject({ severity: "high", title: '"Batch / Lot Number" is not recall-ready', link: { to: "/registers", tab: "traceability" } });
    expect(ws[0]!.evidence).toContain('stops at "Warehouse management"');
    expect(ws[0]!.evidence).toContain("Supplier portal → ERP (finance & orders) is keyed by hand");
    expect(findWeaknesses(createSeed()).some((w) => w.category === "Traceability")).toBe(true);
  });
  it("fixing the chain makes it recall-ready", () => {
    const m = createSeed();
    m.flows.find((f) => f.id === "f13")!.controlled = true;
    m.flows.find((f) => f.id === "f16")!.cdeIds.push("cde-batch");
    expect(traceChain(m, "cde-batch").status).toBe("ready");
    expect(traceabilityWeaknesses(m)).toEqual([]);
  });
  it("an element with no flow is flagged as not documented", () => {
    const m = createSeed();
    m.flows = m.flows.filter((f) => !f.cdeIds.includes("cde-batch"));
    expect(traceChain(m, "cde-batch").status).toBe("not-documented");
    expect(traceabilityWeaknesses(m)[0]!.title).toBe('No traceability chain documented for "Batch / Lot Number"');
  });
  it("Nordvik's lot number is recall-ready and the example stays clean", () => {
    const n = buildNordvikExample(createBlankModel());
    expect(traceChains(n)).toEqual([expect.objectContaining({ cdeName: "Batch / lot number", status: "ready" })]);
    expect(findWeaknesses(n)).toEqual([]);
    expect(src("src/components/gov/StartHere.tsx")).toContain("buildNordvikExample");
  });
  it("a saved demo gets the plant systems and flows; an own model does not", () => {
    const strip = (x: ModelState): ModelState => ({ ...x, systems: x.systems.filter((s) => !["s-srm", "s-mes", "s-tms"].includes(s.id)), flows: x.flows.filter((f) => !["f13", "f14", "f15", "f16"].includes(f.id)) });
    expect(traceChain(upgradeModel(strip(createSeed())), "cde-batch").status).toBe("at-risk");
    expect(upgradeModel({ ...strip(createSeed()), kind: "own" }).systems.some((s) => s.id === "s-mes")).toBe(false);
  });
  it("is a Registers tab and a line in the register summary", () => {
    expect(src("src/routes/registers.tsx")).toContain('<TabsContent value="traceability">');
    expect(buildReport(createSeed()).registers.find((r) => r.register === "Traceability")).toMatchObject({ entries: 2, openGaps: 1 });
  });
});
