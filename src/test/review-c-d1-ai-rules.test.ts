import { describe, expect, it } from "vitest";
import { createSeed } from "@/domain/seed";
import { aiRuleGaps, applyAiGap } from "@/domain/engine/ai-rules";
import { findWeaknesses, healthScore } from "@/domain/engine/validation";
import type { ModelState } from "@/domain/types";

const withRule = (patch: Partial<ModelState["aiRules"][number]>) => {
  const m = createSeed();
  const r = m.aiRules.find((x) => x.source === "Supplier contracts")!;
  Object.assign(r, patch);
  return { m, gaps: aiRuleGaps(m).filter((g) => g.ruleId === r.id) };
};

describe("review C D1: confidential data in AI tools", () => {
  it("Confidential + Allowed is a high gap, fixed in one click by limiting to internal tools", () => {
    const { m, gaps } = withRule({ permission: "Allowed" });
    const g = gaps.find((x) => x.kind === "confidential_allowed")!;
    expect(g.severity).toBe("high");
    expect(applyAiGap(m, g)).toBe(true);
    expect(m.aiRules.find((x) => x.source === "Supplier contracts")!.permission).toBe("Internal AI tools only");
  });
  it("Confidential + Internal AI tools only needs written conditions", () => {
    expect(withRule({ conditions: "" }).gaps.map((g) => g.kind)).toContain("conditions");
    expect(withRule({}).gaps.map((g) => g.kind)).not.toContain("conditions");
    expect(withRule({ sensitivity: "Internal", conditions: "" }).gaps.map((g) => g.kind)).not.toContain("conditions");
  });
});

describe("review C D2: a rule with no decision", () => {
  it("raises No decision yet, not also Never reviewed with Mark reviewed today", () => {
    const m = createSeed();
    const kinds = aiRuleGaps(m).filter((g) => g.source === "Employee records").map((g) => g.kind);
    expect(kinds).toContain("decision");
    expect(kinds).not.toContain("review");
  });
  it("Halvard health after review C", () => {
    const ws = findWeaknesses(createSeed());
    expect([healthScore(ws), ws.length, ws.filter((w) => w.severity === "critical").length]).toEqual([39, 49, 7]);
  });
});
