import { describe, expect, it } from "vitest";
import { createBlankModel, createSeed } from "@/domain/seed";
import { findWeaknesses, healthScore } from "@/domain/engine/validation";
import { answeredMissionIds } from "@/domain/engine/maturity";

describe("evening E10: a mission nobody has assessed is not reported as a maturity gap", () => {
  it("an empty model lists no maturity gaps", () => {
    expect(findWeaknesses(createBlankModel()).filter((w) => w.category === "Maturity")).toEqual([]);
  });
  it("after answering some situations, only those missions can show a gap", () => {
    const m = createBlankModel();
    m.answers["d-owner"] = 1;
    const answered = new Set(answeredMissionIds(m));
    const gaps = findWeaknesses(m).filter((w) => w.category === "Maturity");
    expect(gaps.length).toBe(1);
    expect(answered.size).toBe(1);
    expect(gaps[0]!.title).toMatch(/^Maturity gap in Decide/);
  });
  it("Halvard is at 39 with 49 findings since review C (no Never reviewed on an undecided AI rule), 7 critical", () => {
    const ws = findWeaknesses(createSeed());
    expect(healthScore(ws)).toBe(39);
    expect(ws.length).toBe(49);
    expect(ws.filter((w) => w.severity === "critical").length).toBe(7);
  });
});
