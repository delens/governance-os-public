import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("Review opened from an owner link", () => {
  it("brings the filtered findings into view instead of the model-wide score", () => {
    const src = readFileSync(join(process.cwd(), "src/routes/validate.tsx"), "utf8");
    expect(src).toContain('<Card id="findings" className="scroll-mt-20">');
    expect(src).toMatch(/if \(ownerP === undefined\) return;\s+const t = window\.setTimeout\(\(\) => document\.getElementById\("findings"\)\?\.scrollIntoView/);
  });
});

describe("Review category chips under an owner filter", () => {
  it("list only the categories that owner has", () => {
    const src = readFileSync(join(process.cwd(), "src/routes/validate.tsx"), "utf8");
    expect(src).toContain("const chipCats = ownerId === undefined ? cats : cats.filter((c) => c === cat || byOwner.some((w) => w.category === c));");
    expect(src).toContain("{chipCats.map((c) => <FilterChip");
  });
});
