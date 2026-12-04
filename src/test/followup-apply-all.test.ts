import { describe, expect, it } from "vitest";
import { createSeed } from "@/domain/seed";
import { applySheet, previewSheet } from "@/domain/engine/sheet-import";
import { applyAllAutoFixes, findWeaknesses } from "@/domain/engine/validation";

describe("Apply all simple fixes has no 60 cap", () => {
  it("fixes every auto-fixable finding after a 300-row import, and leaves none behind", () => {
    const m = createSeed();
    applySheet(m, previewSheet(m, "cdes", `Name\n${Array.from({ length: 300 }, (_, i) => `Bulk ${i}`).join("\n")}\n`, "Sales"));
    const before = findWeaknesses(m);
    const fixable = before.filter((w) => w.autoFix).length;
    expect(fixable).toBeGreaterThan(60);
    const out = applyAllAutoFixes(m);
    const after = findWeaknesses(out);
    expect(after.filter((w) => w.autoFix)).toHaveLength(0);
    expect(after.length).toBeLessThan(before.length - 60);
  });
  it("is a no-op when nothing can be fixed, and never makes the findings worse", () => {
    const m = createSeed();
    const out = applyAllAutoFixes(m);
    expect(findWeaknesses(out).length).toBeLessThanOrEqual(findWeaknesses(m).length);
    expect(applyAllAutoFixes(out)).toBe(out);
  });
});
