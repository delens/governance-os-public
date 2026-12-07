import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createSeed } from "@/domain/seed";
import { aiRuleGaps } from "@/domain/engine/ai-rules";

describe("review D: Confidential means IP and commercial data", () => {
  const m = createSeed();
  const conf = m.aiRules!.filter((r) => r.sensitivity === "Confidential");
  it("Halvard has manufacturing Confidential rules, each limited to internal tools with written conditions", () => {
    expect(conf.length).toBeGreaterThanOrEqual(3);
    for (const r of conf) { expect(r.permission).toBe("Internal AI tools only"); expect(r.conditions.trim().length).toBeGreaterThan(10); }
  });
  it("the drawings and bills of materials rule says it is a trade secret and keeps the data out of provider training", () => {
    const r = conf.find((x) => /bills of materials/i.test(x.source))!;
    expect(r.source).toMatch(/trade secret/i);
    expect(r.conditions).toMatch(/no training/i);
    expect(r.cdeIds).toContain("cde-bom");
  });
  it("the supplier contract rule calls out commercial secrets", () => {
    expect(conf.find((x) => x.source === "Supplier contracts")!.conditions).toMatch(/commercial secret/i);
  });
  it("these rules raise no confidential-data gap", () => {
    expect(aiRuleGaps(m).filter((g) => g.kind === "confidential_allowed")).toEqual([]);
  });
  it("the sensitivity help explains Confidential as IP and commercial data, not privacy", () => {
    const s = readFileSync("src/routes/ai-rules.tsx", "utf8");
    expect(s).toMatch(/Confidential means the company's own IP and commercial data/);
    expect(s).toMatch(/Personal data is about people/);
  });
});
