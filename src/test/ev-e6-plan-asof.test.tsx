import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createSeed } from "@/domain/seed";
import { buildReport } from "@/domain/engine/report";
import { DIAGNOSTIC } from "@/domain/diagnostic";

describe("evening E6: the 90-day plan lists actions, and the pack says what date its figures are from", () => {
  it("every diagnostic situation carries an action that starts with a verb, not a question", () => {
    for (const q of DIAGNOSTIC) {
      expect(q.action.length).toBeGreaterThan(20);
      expect(q.action).not.toMatch(/\?$/);
      expect(q.action).not.toBe(q.title);
    }
  });
  it("the plan rows are actions, with the situation and mission as the reason", () => {
    const r = buildReport(createSeed());
    expect(r.next90.length).toBeGreaterThan(0);
    const titles = new Set(DIAGNOSTIC.map((q) => q.title));
    const actions = new Set(DIAGNOSTIC.map((q) => q.action));
    for (const x of r.next90) {
      if (titles.has(x.title)) throw new Error(`plan row is a situation: ${x.title}`);
      if (actions.has(x.title)) expect(x.why).toMatch(/\(.+\)$/);
    }
    expect(r.next90.every((x) => !x.why.endsWith("What happens?"))).toBe(true);
  });
  it("the pack has an as-at line under the figures", () => {
    const s = readFileSync("src/routes/pack.tsx", "utf8");
    expect(s).toContain('data-testid="pack-asof"');
    expect(s).toContain("Changes are measured against the last closed period");
  });
});
