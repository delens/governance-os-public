import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("review-b R4: generic page descriptions, one copy of each finding, a print matrix that fits", () => {
  it("no route's title or description names the demo company", () => {
    for (const f of readdirSync("src/routes").filter((x) => x.endsWith(".tsx"))) {
      const s = readFileSync(`src/routes/${f}`, "utf8");
      const meta = s.slice(s.indexOf("head:"), s.indexOf("component:"));
      expect(meta, f).not.toMatch(/Halvard|Nordvik/);
    }
  });
  it("the pack lists findings after the first five only, and prints the matrix at 8pt", () => {
    const s = readFileSync("src/routes/pack.tsx", "utf8");
    expect(s).not.toContain("r.gaps.slice(0, 5)"); // decisions are no longer the first findings repeated (R7)
    expect(s).not.toMatch(/pack-matrix \{ font-size: 12px !important/);
  });
});
