import { describe, expect, it } from "vitest";
import { createSeed } from "@/domain/seed";
import { cdeHistory, closePeriodInPlace, reportHistory, snapshotNow } from "@/domain/engine/periods";

describe("review-b R14: per-asset history from the period closes", () => {
  it("each close now records the quality of every critical data element that has a rule", () => {
    const m = createSeed();
    const s = snapshotNow(m, "x");
    expect(Object.keys(s.cdeQuality ?? {}).length).toBeGreaterThan(5);
    expect(Object.values(s.cdeQuality!).every((v) => v >= 0 && v <= 100)).toBe(true);
  });
  it("a CDE whose owner gap was fixed since the earlier closes shows its findings going down", () => {
    const m = createSeed();
    const h = cdeHistory(m, "cde-batch");
    expect(h.length).toBe((m.periods ?? []).length + 1);
    expect(h.at(-1)!.label).toBe("Now");
    expect(h[0]!.findings).toBeGreaterThan(h.at(-1)!.findings);
  });
  it("reports get a point per close plus now, and a new close adds one", () => {
    const m = createSeed();
    const r = m.reports![0]!;
    const before = reportHistory(m, r.id).length;
    closePeriodInPlace(m, "Test close");
    expect(reportHistory(m, r.id).length).toBe(before + 1);
    expect(reportHistory(m, r.id).at(-2)!.quality).toBeDefined();
  });
  it("no closes, no history", () => {
    const m = createSeed();
    m.periods = [];
    expect(cdeHistory(m, m.cdes[0]!.id)).toEqual([]);
  });
});
