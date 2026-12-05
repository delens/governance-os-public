import { describe, expect, it } from "vitest";
import { createSeed } from "@/domain/seed";
import { buildRoadmap, PHASE_CAPACITY, PHASES } from "@/domain/engine/knowledge";

describe("day round D5: a roadmap a CDO would sign", () => {
  const items = buildRoadmap(createSeed());
  const inPhase = (i: number) => items.filter((x) => x.phase === PHASES[i]);
  it("caps each phase and leaves work for every phase", () => {
    expect(inPhase(0).length).toBeLessThanOrEqual(PHASE_CAPACITY[0]);
    expect(inPhase(1).length).toBeLessThanOrEqual(PHASE_CAPACITY[1]);
    for (const i of [0, 1, 2]) expect(inPhase(i).length).toBeGreaterThan(0);
  });
  it("never leaves sign-off of an existing draft to the last phase, and signs drafts off per mission", () => {
    const approvals = items.filter((x) => x.title.startsWith("Approve"));
    expect(approvals.length).toBeGreaterThan(0);
    expect(approvals.every((x) => x.phase !== PHASES[2])).toBe(true);
    expect(new Set(approvals.map((x) => x.area)).size).toBe(approvals.length);
  });
  it("puts serious practice gaps in the first quarter and keeps acronyms", () => {
    expect(items.filter((x) => x.kind === "maturity" && x.effort === "L").every((x) => x.phase === PHASES[0])).toBe(true);
    expect(items.some((x) => x.title.includes("DQ scorecard"))).toBe(true);
  });
});
