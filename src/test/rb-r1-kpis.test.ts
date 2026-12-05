import { describe, expect, it } from "vitest";
import { createSeed, createBlankModel, upgradeModel } from "@/domain/seed";
import { buildNordvikExample } from "@/domain/examples/nordvik-trace";
import { kpiCurrent, kpiTrend } from "@/domain/engine/metrics";

describe("review-b R1: measures mean what their names say", () => {
  it("steward time counts seats with a person at 50% or more; a low or vacant seat counts against it", () => {
    const m = createSeed();
    const k8 = m.kpis.find((k) => k.id === "k8")!;
    expect(k8.name).toBe("Stewards with enough time for governance");
    expect(k8.direction).toBe("higher");
    expect(kpiCurrent(m, k8)).toBe(67); // Finance steward at 40% is Low capacity on Operating model
    expect(k8.history).toEqual([33, 33, 33, 67, 67, 67]); // the seed history is not rescaled
    m.roles.find((r) => r.id === "r-sales-steward")!.capacity = 0;
    expect(kpiCurrent(m, k8)).toBe(33);
  });
  it("an old saved demo with the utilisation measure is upgraded and its period points on the old scale are dropped", () => {
    const m = createSeed();
    const k8 = m.kpis.find((k) => k.id === "k8")!;
    Object.assign(k8, { name: "Steward capacity utilisation", formula: "Average steward load (100 - availability)", target: 60, direction: "lower", history: [31, 32, 34, 35, 36, 38] });
    for (const p of m.periods ?? []) p.kpis["k8"] = 35;
    const u = upgradeModel(m);
    const n = u.kpis.find((k) => k.id === "k8")!;
    expect(n.name).toBe("Stewards with enough time for governance");
    expect(n.direction).toBe("higher");
    expect((u.periods ?? []).every((p) => p.kpis["k8"] === undefined)).toBe(true);
    expect(kpiTrend(u, n).at(-1)).toBe(67);
  });
  it("lineage counts every critical data element and the finished example meets its target", () => {
    const n = buildNordvikExample(createBlankModel());
    const k = n.kpis.find((x) => x.id === "k-lineage")!;
    expect(kpiCurrent(n, k)).toBeGreaterThanOrEqual(k.target);
    const h = createSeed();
    const k4 = h.kpis.find((x) => x.id === "k4")!;
    expect(kpiCurrent(h, k4)).toBe(Math.round(h.cdes.reduce((a, c) => a + c.lineageCoverage, 0) / h.cdes.length));
  });
});
