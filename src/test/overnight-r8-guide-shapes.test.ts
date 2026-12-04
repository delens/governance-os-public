import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { GUIDE_SHAPES, guideShape, needsDeliveryCheck } from "../domain/guide-shapes";
import { ITEM_GUIDES } from "../domain/item-guides";

describe("guide shapes stay in step with the guides", () => {
  it("has exactly one shape per guide, with the same counts, owner and evidence check", () => {
    expect(Object.keys(GUIDE_SHAPES).sort()).toEqual(Object.keys(ITEM_GUIDES).sort());
    for (const g of Object.values(ITEM_GUIDES)) {
      expect(guideShape(g.id), g.id).toEqual({ done: g.done.length, deliverables: g.deliverables.length, owner: g.owner, checked: g.kind === "practice" || g.kind === "output" });
      expect(needsDeliveryCheck(g.id)).toBe(g.kind === "practice" || g.kind === "output");
    }
    expect(guideShape("nope")).toBeUndefined();
    expect(needsDeliveryCheck("nope")).toBe(false);
  });
  it("the engine, seed and store do not pull in the guide prose", () => {
    const heavy = /from ["'](\.\.?\/)*(item-guides|guides\/(decide|trust|know|protect|estate1|estate2|stick))["']|@\/domain\/item-guides/;
    const dirs = ["src/domain/engine", "src/store", "src/lib"];
    for (const d of dirs) for (const f of readdirSync(join(process.cwd(), d), { recursive: true }) as string[]) {
      if (!/\.tsx?$/.test(f)) continue;
      expect(readFileSync(join(process.cwd(), d, f), "utf8"), `${d}/${f}`).not.toMatch(heavy);
    }
    for (const f of ["seed.ts", "seed-delivery.ts", "seed-practice.ts", "practice.ts", "knowledge.ts"]) expect(readFileSync(join(process.cwd(), "src/domain", f), "utf8"), f).not.toMatch(heavy);
  });
});

describe("no react-query on first load", () => {
  it("root and router do not import it", () => {
    for (const f of ["src/routes/__root.tsx", "src/router.tsx"]) expect(readFileSync(join(process.cwd(), f), "utf8")).not.toContain("react-query");
  });
});
