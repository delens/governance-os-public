import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const src = (p: string) => readFileSync(`src/${p}`, "utf8");

describe("evening E13: the charting library stays out of the first load", () => {
  it("only lazily loaded files import it", () => {
    for (const f of ["routes/validate.tsx", "routes/dq-issues.tsx", "components/gov/charts.tsx"]) expect(src(f)).not.toContain('from "recharts"');
    expect(src("components/gov/charts.tsx")).toContain('lazy(() => import("./category-chart"))');
    expect(src("routes/dq-issues.tsx")).toContain('lazy(() => import("@/components/gov/DqScorecard")');
  });
  it("the category chart waits until after first paint, so a folded section on a phone never loads it", () => {
    const s = src("components/gov/charts.tsx");
    expect(s).toContain("window.setTimeout(() => setGo(true), 400)");
    expect(s).toContain("window.clearTimeout(t)");
  });
});
