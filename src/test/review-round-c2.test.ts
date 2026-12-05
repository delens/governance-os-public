import { describe, expect, it } from "vitest";
import { createBlankModel, createSeed } from "../domain/seed";
import { buildNordvikExample } from "../domain/examples/nordvik-trace";
import { findWeaknesses, healthScore } from "../domain/engine/validation";
import { aiRuleGaps } from "../domain/engine/ai-rules";
import { formatMoney, currencySign } from "../domain/engine/cost";
import { buildReport } from "../domain/engine/report";
import { DEPLOYER_DUTIES } from "../domain/types";

describe("review round C2", () => {
  it("Halvard has DQ rules on its manufacturing data, some short of acceptable", () => {
    const m = createSeed();
    for (const id of ["cde-material", "cde-bom", "cde-plant", "cde-batch", "cde-yield"]) {
      expect(m.dqRules.some((r) => (r.kind ?? "business") === "business" && r.links.some((l) => l.cdeId === id))).toBe(true);
    }
    const ws = findWeaknesses(m);
    expect(ws.map((w) => w.title)).toContain("15 of 30 CDEs have no DQ rule");
    expect(healthScore(ws)).toBeLessThan(60);
  });

  it("the report says how many results are measured and how many are typed in", () => {
    const r = buildReport(createSeed());
    expect(r.dq.measured).toBeGreaterThan(0);
    expect(r.dq.measured).toBeLessThan(r.dq.business);
  });

  it("formats costs in the model currency without converting", () => {
    const m = createSeed();
    expect(formatMoney(m, 1200)).toContain("€");
    m.currency = "PLN"; m.kind = "own"; // the demo itself stays in euros (review-b R6)
    expect(formatMoney(m, 1200)).toMatch(/zł|PLN/);
    expect(currencySign("GBP")).toBe("£");
  });

  it("flags sensitive data sent to a tool without a signed agreement or with vendor training", () => {
    const m = createSeed();
    const g = aiRuleGaps(m).filter((x) => x.ruleId === "air-orders").map((x) => x.kind);
    expect(g).toContain("tool_dpa");
    expect(g).toContain("tool_training");
    const t = m.aiTools!.find((x) => x.id === "tool-planning")!;
    t.dpa = "signed"; t.training = "no";
    expect(aiRuleGaps(m).filter((x) => x.ruleId === "air-orders").map((x) => x.kind)).not.toContain("tool_dpa");
  });

  it("asks a high-risk deployer use to confirm the Article 26 and 27 duties", () => {
    const m = createSeed();
    const r = m.aiRules[0]!;
    r.aiActRisk = "high-risk"; r.actRole = "deployer"; r.permission = "Internal AI tools only";
    const gap = aiRuleGaps(m).find((x) => x.ruleId === r.id && x.kind === "deployer_duties");
    expect(gap?.title).toBe(`7 of 7 deployer duties not confirmed`);
    expect(gap?.fix).toContain("Art. 26(6)");
    r.duties = DEPLOYER_DUTIES.map((d) => d.id);
    expect(aiRuleGaps(m).some((x) => x.ruleId === r.id && x.kind === "deployer_duties")).toBe(false);
  });

  it("the finished example stays clean", () => {
    const n = buildNordvikExample(createBlankModel());
    const ws = findWeaknesses(n);
    expect(ws).toHaveLength(0);
    expect(healthScore(ws)).toBe(100);
  });
});
