import { describe, expect, it } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { createSeed } from "@/domain/seed";
import { passRateByStakes } from "@/domain/engine/dq";
import { StatFigure } from "@/components/gov/ui";
import { healthTone, issuesTone, ownedTone } from "@/lib/tone";

const DEMO = createSeed();

describe("U6: pass rate split by stakes", () => {
  it("splits Halvard results into reported data and day-to-day data", () => {
    const s = passRateByStakes(DEMO);
    expect(s.external.results).toBeGreaterThan(0);
    expect(s.operational.results).toBeGreaterThan(0);
    expect(s.external.rate).not.toBeNull();
  });
  it("gives no rate when no rule covers the data", () => {
    const s = passRateByStakes({ ...DEMO, dqRules: [] });
    expect(s.external.rate).toBeNull();
    expect(s.operational.rate).toBeNull();
  });
  it("the scorecard shows both figures", () => {
    const src = readFileSync("src/components/gov/DqScorecard.tsx", "utf8");
    expect(src).toContain('data-testid="scorecard-stakes"');
    expect(src).toContain("passRateByStakes(m)");
  });
});

describe("U9: pack and report figures look like the Stat cards", () => {
  it("colours a figure with the same thresholds everywhere", () => {
    expect([healthTone(80), healthTone(60), healthTone(30)]).toEqual(["good", "warn", "bad"]);
    expect([ownedTone(100), ownedTone(90), ownedTone(50)]).toEqual(["good", "warn", "bad"]);
    expect([issuesTone(0, 0), issuesTone(3, 0), issuesTone(3, 1)]).toEqual(["good", "warn", "bad"]);
  });
  it("renders the label in the Stat style and tones the number", () => {
    render(<StatFigure label="Open data issues" value={4} tone="bad" />);
    expect(screen.getByText("Open data issues").className).toContain("uppercase");
    expect(screen.getByText("4").className).toContain("text-destructive");
    cleanup();
  });
  it("pack and report use the shared figure", () => {
    for (const f of ["src/routes/pack.tsx", "src/routes/report.tsx"]) expect(readFileSync(f, "utf8")).toContain("<StatFigure");
  });
  it("status badges use the semantic variants, not hand-picked colours", () => {
    for (const f of ["src/routes/catalog.tsx", "src/routes/design.tsx", "src/routes/configure.tsx", "src/components/gov/ExceptionsRegister.tsx"]) {
      expect(readFileSync(f, "utf8")).not.toMatch(/<Badge[^>]*className="[^"]*(bg|text)-(warning|destructive)/);
      expect(readFileSync(f, "utf8")).not.toMatch(/rounded-full border border-destructive\/30/);
    }
  });
});
