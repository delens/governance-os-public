import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { healthReadiness } from "../domain/engine/health-readiness";
import { createSeed, createBlankModel } from "../domain/seed";
import { buildNordvikExample } from "../domain/examples/nordvik-trace";
import { findWeaknesses, healthScore } from "../domain/engine/validation";

describe("health readiness", () => {
  it("an empty own model would score high, which is the problem", () => {
    expect(healthScore(findWeaknesses(createBlankModel()))).toBeGreaterThan(80);
  });
  it("an empty own model is not scored and says what to add", () => {
    const r = healthReadiness(createBlankModel());
    expect(r.scored).toBe(false);
    expect(r.missing).toEqual(["a governance process", "a critical data element"]);
    expect(r.note).toContain("Add a governance process and a critical data element first");
  });
  it("is scored once there is one process and one critical data element", () => {
    const demo = createSeed();
    const m = { ...createBlankModel(), processes: demo.processes.slice(0, 1), cdes: demo.cdes.slice(0, 1) };
    expect(healthReadiness(m).scored).toBe(true);
    expect(healthReadiness({ ...m, cdes: [] }).missing).toEqual(["a critical data element"]);
    expect(healthReadiness({ ...m, processes: [] }).missing).toEqual(["a governance process"]);
  });
  it("the demo and the completed example are always scored", () => {
    expect(healthReadiness(createSeed()).scored).toBe(true);
    expect(healthReadiness(buildNordvikExample(createBlankModel())).scored).toBe(true);
  });
  it("the pages that show the score all check readiness", () => {
    for (const f of ["overview", "validate", "implement", "report"]) {
      expect(readFileSync(`src/routes/${f}.tsx`, "utf8"), f).toContain("healthReadiness");
    }
  });
});
