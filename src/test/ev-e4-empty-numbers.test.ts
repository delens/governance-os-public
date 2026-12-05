import { describe, expect, it } from "vitest";
import { createBlankModel, createSeed } from "@/domain/seed";
import { answeredMissionIds, maturityFigure, seatCounts, seatSub } from "@/domain/engine/maturity";

describe("evening E4: a new model's figures agree with each other", () => {
  it("before any answer the maturity reads not assessed, not 1 / 5", () => {
    const m = createBlankModel();
    expect(answeredMissionIds(m)).toEqual([]);
    expect(maturityFigure(m, 1, "Ad hoc")).toEqual({ value: "—", sub: "Not assessed yet: answer the diagnostic" });
  });
  it("Halvard keeps its maturity label", () => {
    const m = createSeed();
    expect(maturityFigure(m, 2.2, "Emerging").value).toBe("2.2 / 5");
  });
  it("starter seats are counted as to name, not vacant, everywhere", () => {
    const m = createBlankModel();
    const c = seatCounts(m);
    expect(c.vacant).toBe(0);
    expect(c.toName).toBe(m.roles.length);
    expect(seatSub(c)).toBe(`${m.roles.length} starter seats to name`);
    const h = seatCounts(createSeed());
    expect(seatSub(h)).toBe("1 vacant");
  });
});
