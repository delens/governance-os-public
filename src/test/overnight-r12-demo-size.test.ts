import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createBlankModel, createSeed } from "@/domain/seed";
import { buildNordvikExample } from "@/domain/examples/nordvik-trace";
import { applySheet, previewSheet } from "@/domain/engine/sheet-import";
import { findWeaknesses } from "@/domain/engine/validation";
import { atDemoSize, DEMO_SHIPPED } from "@/domain/engine/demo-size";

describe("round 12a: 'typical for a mid-sized manufacturer' only at the demo's shipped size", () => {
  it("the constants match the shipped demo", () => {
    const m = createSeed();
    expect(m.cdes.length).toBe(DEMO_SHIPPED.cdes);
    expect(m.terms.length).toBe(DEMO_SHIPPED.terms);
    expect(findWeaknesses(m).length).toBe(DEMO_SHIPPED.findings);
  });
  it("true for the shipped demo and a few edits; false after a bulk import or for the completed example", () => {
    const m = createSeed();
    expect(atDemoSize(m, findWeaknesses(m).length)).toBe(true);
    applySheet(m, previewSheet(m, "cdes", `Name\n${Array.from({ length: 3 }, (_, i) => `Extra ${i}`).join("\n")}\n`, "Sales"));
    expect(atDemoSize(m, findWeaknesses(m).length)).toBe(true);
    applySheet(m, previewSheet(m, "cdes", `Name\n${Array.from({ length: 300 }, (_, i) => `Bulk ${i}`).join("\n")}\n`, "Sales"));
    expect(atDemoSize(m, findWeaknesses(m).length)).toBe(false);
    const ex = buildNordvikExample(createBlankModel());
    expect(atDemoSize(ex, findWeaknesses(ex).length)).toBe(false);
  });
  it("the page uses it", () => {
    expect(readFileSync("src/routes/overview.tsx", "utf8")).toContain("atDemoSize(m, ws.length) ?");
  });
});
