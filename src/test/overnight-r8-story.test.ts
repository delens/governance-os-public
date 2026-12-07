import { describe, expect, it } from "vitest";
import { createSeed } from "../domain/seed";
import { missionCoverage } from "../domain/engine/knowledge";
import { findWeaknesses, healthScore } from "../domain/engine/validation";
import { simulate, defaultChoices } from "../domain/engine/simulation";
import { SCENARIOS } from "../domain/scenarios";
import { whereToStart } from "../domain/engine/ninety-day-plan";
import { buildBlueprint } from "../domain/engine/blueprint";
import { DEMO_EDITION } from "../lib/demo-freshness";

describe("the demo tells one story", () => {
  const m = createSeed();
  it("has one past stress-test run: the filing-deadline break behind DQ-1041, resolved late", () => {
    expect(m.runs).toHaveLength(1);
    const r = m.runs[0]!;
    expect(r.scenarioId).toBe("sc-b");
    expect(Date.parse(r.date)).toBeLessThan(Date.now() - 14 * 86400000);
    expect(r.result.outcome).toBe("Resolved");
    expect(r.result.totalHours).toBeGreaterThan(r.result.deadlineHours);
    expect(r.result.score).toBeGreaterThanOrEqual(30);
    expect(r.result.score).toBeLessThanOrEqual(60);
    expect(m.dqIssues.find((i) => i.id === "DQ-1041")!.title).toMatch(/unit prices/i);
  });
  it("the run matches the model it was played against", () => {
    const sc = SCENARIOS.find((s) => s.id === "sc-b")!;
    expect(simulate(m, sc, defaultChoices(sc)).score).toBe(m.runs[0]!.result.score);
    expect(m.runs[0]!.modelVersion).toBe(m.version);
  });
  it("missions read as mid-maturity: one strong (Trust), some developing, the rest weak", () => {
    const mc = missionCoverage(m);
    expect(mc.filter((s) => s.status === "Strong").map((s) => s.mission.id)).toEqual(["trust"]);
    expect(mc.filter((s) => s.status === "Developing").length).toBeGreaterThanOrEqual(2);
    expect(mc.filter((s) => s.status === "Weak").length).toBeLessThanOrEqual(3);
  });
  it("the past run moves no headline number: health (still in the 35-50 band), critical findings, biggest gap", () => {
    const ws = findWeaknesses(m);
    const noRun = { ...createSeed(), runs: [] };
    const ws0 = findWeaknesses(noRun);
    expect(healthScore(ws)).toBeGreaterThanOrEqual(35);
    expect(healthScore(ws)).toBeLessThanOrEqual(50);
    expect(healthScore(ws)).toBe(healthScore(ws0));
    expect(ws.filter((w) => w.severity === "critical").length).toBe(ws0.filter((w) => w.severity === "critical").length);
    expect(whereToStart(m)[0]!.title).toBe(whereToStart(noRun)[0]!.title);
  });
  it("the blueprint picks up the run and the demo edition was bumped", () => {
    expect(buildBlueprint(m).sections[0]!.md).toContain(`The most recent stress-test scored ${m.runs[0]!.result.score}/100 (resolved late`);
    expect(DEMO_EDITION).toBe("2026-12-05.2");
  });
});
