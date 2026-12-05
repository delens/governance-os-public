import { describe, expect, it } from "vitest";
import { createSeed } from "@/domain/seed";
import { aiRuleGaps } from "@/domain/engine/ai-rules";
import { disposalOverdue, lifecycleWeaknesses } from "@/domain/engine/registers";

describe("review-b R2: retention and the AI Act impact assessment", () => {
  it("batch records are a normal 15-year archive with an evidenced archive run, not a legal hold", () => {
    const m = createSeed();
    const b = m.retentionRules!.find((r) => r.id === "rr-batch")!;
    expect(b.legalHold).toBe(false);
    expect(b.action).toBe("archive");
    expect(disposalOverdue(b)).toBe(false);
    b.lastDisposal = "";
    expect(lifecycleWeaknesses(m).some((w) => w.title === 'No evidenced archive run for "Batch and lot traceability records"')).toBe(true);
  });
  it("the impact assessment is only asked for when Article 27 applies", () => {
    const m = createSeed();
    const r = m.aiRules[0]!;
    r.aiActRisk = "high-risk"; r.actRole = "deployer"; r.permission = "Internal AI tools only";
    r.duties = ["instructions", "oversight", "input", "monitor", "logs", "workers", "informed"];
    expect(aiRuleGaps(m).some((x) => x.ruleId === r.id && x.kind === "deployer_duties")).toBe(false);
    r.friaApplies = true;
    const g = aiRuleGaps(m).find((x) => x.ruleId === r.id && x.kind === "deployer_duties");
    expect(g?.title).toBe("1 of 8 deployer duties not confirmed");
    expect(g?.fix).toContain("Art. 27");
  });
});
