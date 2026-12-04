import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createBlankModel, createSeed, upgradeModel } from "../domain/seed";
import { buildNordvik } from "../domain/examples/nordvik";
import { applyCost, dqExposure, exposureTotal } from "../domain/engine/cost";
import { sinceLastPeriod } from "../domain/engine/periods";
import { buildReport } from "../domain/engine/report";
import type { DQIssue, ModelState } from "../domain/types";

const src = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("cost of poor data quality", () => {
  it("demo exposure: open issues plus breached rules without an open issue, counted once", () => {
    const e = dqExposure(createSeed());
    expect(e.total).toBe(89500);
    const ids = e.items.map((i) => i.id);
    expect(ids).toEqual(expect.arrayContaining(["DQ-1050", "DQ-1041", "grade_domain"]));
    expect(ids).not.toContain("data_on_time");
    expect(ids).not.toContain("price_populated");
    expect(ids).not.toContain("leadtime_unit_valid");
    expect(e.items[0]).toMatchObject({ id: "DQ-1050", cost: 22000 });
    expect(e.byDriver[0]).toMatchObject({ driver: "late deliveries", cost: 34500, count: 2 });
  });
  it("closing an issue while its rule still fails moves the cost to the rule", () => {
    const m = createSeed();
    m.dqIssues.find((i) => i.id === "DQ-1050")!.stage = "Closed";
    const e = dqExposure(m);
    expect(e.total).toBe(89500);
    expect(e.items.find((i) => i.id === "leadtime_unit_valid")?.cost).toBe(22000);
    for (const r of m.dqRules) if (r.id === "leadtime_unit_valid" || r.implementsRuleId === "leadtime_unit_valid") r.passRate = 99.8;
    expect(dqExposure(m).total).toBe(67500);
  });
  it("an empty or zero amount clears the estimate", () => {
    const i = { costPerMonth: 100, costDriver: "scrap" } as Pick<DQIssue, "costPerMonth" | "costDriver">;
    applyCost(i, { amount: "2500.4" });
    expect(i.costPerMonth).toBe(2500);
    applyCost(i, { driver: "returns" });
    expect(i.costDriver).toBe("returns");
    applyCost(i, { amount: "" });
    expect(i).toEqual({});
  });
  it("Nordvik carries small estimates; a blank model has none", () => {
    expect(dqExposure(buildNordvik(createBlankModel())).total).toBe(7400);
    expect(exposureTotal(createBlankModel())).toBeUndefined();
    expect(buildReport(createBlankModel()).exposure).toBeUndefined();
  });
  it("the steering report shows the total, the top drivers and the move since last period", () => {
    const r = buildReport(createSeed());
    expect(r.exposure?.total).toBe(89500);
    expect(r.sincePeriod?.exposure).toEqual({ before: 100000, now: 89500 });
    const page = src("src/routes/report.tsx");
    expect(page).toContain('data-testid="report-exposure"');
    expect(page).toContain("Top cost drivers");
    expect(src("src/components/gov/DqScorecard.tsx")).toContain('data-testid="dq-exposure"');
  });
  it("no period, no comparison", () => {
    const m = createSeed();
    m.periods = [];
    expect(sinceLastPeriod(m)).toBeUndefined();
  });
  it("a saved demo without estimates gets them; an own model does not", () => {
    const strip = (x: ModelState): ModelState => ({ ...x, dqRules: x.dqRules.map(({ costPerMonth: _c, costDriver: _d, ...r }) => r), dqIssues: x.dqIssues.map(({ costPerMonth: _c, costDriver: _d, ...i }) => i) });
    expect(dqExposure(upgradeModel(strip(createSeed()))).total).toBe(89500);
    expect(exposureTotal(upgradeModel({ ...strip(createSeed()), kind: "own" }))).toBeUndefined();
  });
});
