import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createSeed } from "@/domain/seed";
import { ninetyDayPlan, planAction, planReason } from "@/domain/engine/ninety-day-plan";

const src = (p: string) => readFileSync(`src/${p}`, "utf8");

describe("evening E14: the Assess 90-day plan leads with the action, like the pack and the diagnostic result", () => {
  it("the helper returns the action and the situation title", () => {
    const item = ninetyDayPlan(createSeed())[0]!.item;
    expect(planAction(item)).toBe(item.action);
    expect(planReason(item)).toBe(item.title);
    expect(planAction(item)).not.toBe(planReason(item));
    expect(planAction(item)).not.toMatch(/\?$/);
  });
  it("Assess and the diagnostic result both use the helper", () => {
    for (const f of ["routes/assess.tsx", "components/gov/DiagnosticReport.tsx"]) {
      const s = src(f);
      expect(s).toContain("{planAction(item)}");
      expect(s).toContain("{planReason(item)}");
      expect(s).not.toContain("{item.title}</button>");
      expect(s).not.toContain("{item.action}</span>");
    }
  });
});
