import { describe, expect, it } from "vitest";
import { createSeed } from "../domain/seed";
import { findWeaknesses, healthScore } from "../domain/engine/validation";
import { dqExposure, exposureTrend } from "../domain/engine/cost";
import { buildReport } from "../domain/engine/report";
import { kpiCurrent } from "../domain/engine/metrics";

const m = createSeed();
const ws = findWeaknesses(m);

describe("Halvard demo reads as a mid-maturity manufacturer", () => {
  it("health is between 35 and 50 with a focused set of gaps", () => {
    const h = healthScore(ws);
    expect(h).toBeGreaterThanOrEqual(35);
    expect(h).toBeLessThanOrEqual(50);
    expect(ws.length).toBeLessThanOrEqual(50);
  });
  it("keeps a handful of critical findings", () => {
    const crit = ws.filter((w) => w.severity === "critical").length;
    expect(crit).toBeGreaterThanOrEqual(6);
    expect(crit).toBeLessThanOrEqual(9);
  });
  it("leaves one or two teaching gaps per register", () => {
    for (const cat of ["Master data", "Reference data", "Personal data", "Retention", "Certified reports", "Documents", "Traceability", "Data contracts", "Storage & Operations"]) {
      const n = ws.filter((w) => w.category === cat).length;
      expect(n, cat).toBeGreaterThanOrEqual(1);
      expect(n, cat).toBeLessThanOrEqual(2);
    }
  });
});

describe("the same numbers on every page", () => {
  it("cost: scorecard, trend and report agree", () => {
    const e = dqExposure(m);
    const t = exposureTrend(m);
    const r = buildReport(m);
    expect(t.at(-1)!.exposure).toBe(e.total);
    expect(r.exposure!.total).toBe(e.total);
    expect(r.sincePeriod!.exposure!.now).toBe(e.total);
    expect(r.sincePeriod!.exposure!.before).toBe(t.at(-2)!.exposure);
  });
  it("each measure's latest history point is its live value", () => {
    for (const k of m.kpis) if (k.history.length) expect(k.history.at(-1), k.id).toBe(kpiCurrent(m, k));
  });
  it("the report's health is the Review page's health", () => {
    const r = buildReport(m);
    expect(r.sincePeriod!.health.now).toBe(healthScore(ws));
  });
});
