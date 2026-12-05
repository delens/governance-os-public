import { describe, expect, it } from "vitest";
import { createSeed, withDemoAdditions } from "@/domain/seed";
import { cdeHistory } from "@/domain/engine/periods";

describe("evening E3: the demo's past closes vary plausibly and stay the same on every load", () => {
  it("quality per data element differs across the seeded closes, most improving towards now", () => {
    const m = createSeed();
    const ids = Object.keys(m.periods![0]!.cdeQuality ?? {});
    expect(ids.length).toBeGreaterThan(5);
    const moved = ids.filter((id) => new Set(m.periods!.map((p) => p.cdeQuality![id])).size > 1);
    expect(moved.length).toBeGreaterThan(ids.length / 2);
    const improved = ids.filter((id) => m.periods![0]!.cdeQuality![id]! < m.periods!.at(-1)!.cdeQuality![id]!);
    expect(improved.length).toBeGreaterThan(ids.length / 3);
    expect(JSON.stringify(createSeed().periods!.map((p) => p.cdeQuality))).toBe(JSON.stringify(m.periods!.map((p) => p.cdeQuality)));
  });
  it("earlier measures follow each measure's own history", () => {
    const m = createSeed();
    const k = m.kpis.find((x) => x.id === "k9")!;
    expect(m.periods![0]!.kpis["k9"]).toBe(k.history[k.history.length - 4]);
    expect(m.periods![1]!.kpis["k9"]).toBe(k.history[k.history.length - 3]);
  });
  it("a CDE trend is no longer flat", () => {
    const m = createSeed();
    const id = Object.keys(m.periods![0]!.cdeQuality!).find((x) => new Set(m.periods!.map((p) => p.cdeQuality![x])).size > 1)!;
    expect(new Set(cdeHistory(m, id).map((p) => p.quality)).size).toBeGreaterThan(1);
  });
  it("a saved demo with flat seeded closes is repaired; a varied one is left alone", () => {
    const old = createSeed();
    old.periods = old.periods!.map((p) => { const { cdeQuality: _q, ...rest } = p; return rest; });
    const fixed = withDemoAdditions(old);
    expect(fixed.periods![0]!.cdeQuality).toEqual(createSeed().periods![0]!.cdeQuality);
    const varied = createSeed();
    varied.periods![0]!.cdeQuality = { x: 1 };
    expect(withDemoAdditions(varied).periods![0]!.cdeQuality).toEqual({ x: 1 });
  });
});
