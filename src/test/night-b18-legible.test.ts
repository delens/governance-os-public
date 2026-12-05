import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const FILES = [
  "src/components/gov/ui.tsx",
  "src/components/gov/BiasPanel.tsx",
  "src/components/gov/DiagnosticReport.tsx",
  "src/routes/report.tsx",
  "src/routes/configure.tsx",
  "src/routes/roadmap.tsx",
  "src/routes/assess.tsx",
];

describe("night round B18: badges, labels and notes are at least 12 px", () => {
  for (const f of FILES) {
    it(`${f} has no 10 or 11 px text`, () => {
      expect(readFileSync(f, "utf8")).not.toMatch(/text-\[1[01]px\]/);
    });
  }
  it("severity and gap badges are 12 px everywhere they are used", () => {
    const s = readFileSync("src/components/gov/ui.tsx", "utf8");
    expect(s).toMatch(/SevBadge[^\n]*text-xs/);
    expect(s).toMatch(/GapBadge[\s\S]{0,200}text-xs/);
  });
});
