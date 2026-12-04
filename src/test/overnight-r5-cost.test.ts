import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createBlankModel, createSeed } from "../domain/seed";
import { dqExposure, exposureByOwner, exposureTrend } from "../domain/engine/cost";

const src = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("cost trend", () => {
  it("the demo has three closes a month apart and a falling exposure", () => {
    const m = createSeed();
    const t = exposureTrend(m);
    expect(t).toHaveLength(4);
    expect(new Set(t.slice(0, 3).map((p) => p.month)).size).toBe(3);
    expect(t.at(-1)).toMatchObject({ label: "Now", current: true, exposure: dqExposure(m).total });
    for (let i = 1; i < t.length; i++) expect(t[i]!.exposure).toBeLessThan(t[i - 1]!.exposure);
  });
  it("keeps the last close of a month and skips closes without an estimate", () => {
    const m = createSeed();
    const { exposure: _x, ...bare } = m.periods![0]!;
    m.periods = [
      { ...m.periods![0]!, at: "2026-05-03T10:00:00Z", exposure: 1000 },
      { ...m.periods![0]!, at: "2026-05-28T10:00:00Z", exposure: 900 },
      { ...bare, at: "2026-06-28T10:00:00Z" },
    ];
    const t = exposureTrend(m);
    expect(t.map((p) => [p.month, p.exposure]).slice(0, -1)).toEqual([["2026-05", 900]]);
  });
  it("is empty for a model without estimates", () => {
    expect(exposureTrend(createBlankModel())).toEqual([]);
  });
  it("the scorecard draws it", () => {
    expect(src("src/components/gov/DqScorecard.tsx")).toContain('data-testid="dq-exposure-trend"');
  });
});

describe("cost per owner", () => {
  it("adds up to the total and names a missing owner", () => {
    const m = createSeed();
    const e = dqExposure(m);
    const o = exposureByOwner(m, e);
    expect(o.reduce((a, x) => a + x.cost, 0)).toBe(e.total);
    expect(o.reduce((a, x) => a + x.count, 0)).toBe(e.items.length);
    expect(o[0]!.owner).toBe("Sales Data Owner");
    expect(o.some((x) => x.ownerRoleId === null && x.owner === "No owner")).toBe(true);
  });
  it("falls back to the CDE owner when the issue has none", () => {
    const m = createSeed();
    const i = m.dqIssues.find((x) => x.stage !== "Closed" && (x.costPerMonth ?? 0) > 0)!;
    const cde = m.cdes.find((c) => c.id === i.cdeId)!;
    i.ownerRoleId = null;
    cde.ownerRoleId = "r-hodg";
    const o = exposureByOwner(m);
    expect(o.find((x) => x.ownerRoleId === "r-hodg")!.cost).toBeGreaterThanOrEqual(i.costPerMonth!);
  });
  it("the report shows it", () => {
    expect(src("src/routes/report.tsx")).toContain('"Accountable owner"');
  });
});
