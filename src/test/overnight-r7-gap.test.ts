import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createSeed } from "../domain/seed";
import { ninetyDayPlan } from "../domain/engine/ninety-day-plan";
import { findWeaknesses } from "../domain/engine/validation";

const src = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("the 90-day plan shows maturity gaps, not findings", () => {
  it("labels plan items with the gap to target, never a severity word", () => {
    for (const f of ["src/routes/assess.tsx", "src/components/gov/DiagnosticReport.tsx"]) {
      const s = src(f);
      expect(s, f).toContain("<GapBadge gap={item.gap} />");
      expect(s, f).not.toContain("<SevBadge s={item.severity} />");
    }
  });
  it("in the demo, the plan's gaps are real gaps and Review keeps its own critical count", () => {
    const m = createSeed();
    const plan = ninetyDayPlan(m);
    expect(plan.length).toBeGreaterThan(0);
    for (const p of plan) expect(p.item.gap).toBeGreaterThan(0);
    const crit = findWeaknesses(m).filter((w) => w.severity === "critical").length;
    expect(crit).toBeLessThanOrEqual(9);
  });
});
